import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { classifyAndMapGeminiError } from "../src/services/gemini.service.js";
import {
  buildCalendarExports,
  buildGoogleCalendarUrl,
  buildIcsContent,
  escapeIcsText,
} from "../src/utils/calendar.js";
import {
  buildDocumentChecklist,
  computeChecklistProgress,
} from "../src/utils/checklist.js";

function startTestServer(options = {}) {
  const app = createApp(options);
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${address.port}`,
      });
    });
  });
}

test("Step 4A: classifies 401, 403, 429, 503, timeout/network, and invalid model errors safely", () => {
  const e401 = classifyAndMapGeminiError(
    Object.assign(new Error("API key not valid"), { status: 401 }),
    { elapsedMs: 120 }
  );
  assert.equal(e401.statusCode, 401);
  assert.equal(e401.errorCategory, "authentication_error");
  assert.equal(e401.safeDetails.httpStatus, 401);

  const e403 = classifyAndMapGeminiError(
    Object.assign(new Error("PERMISSION_DENIED"), { status: 403 }),
    { elapsedMs: 80 }
  );
  assert.equal(e403.statusCode, 403);
  assert.equal(e403.errorCategory, "permission_error");

  const e429 = classifyAndMapGeminiError(
    Object.assign(new Error("RESOURCE_EXHAUSTED"), {
      status: 429,
      headers: new Headers({ "Retry-After": "12" }),
    }),
    { elapsedMs: 95 }
  );
  assert.equal(e429.statusCode, 429);
  assert.equal(e429.errorCategory, "rate_limit_or_quota");
  assert.equal(e429.retryAfter, 12);

  const e503 = classifyAndMapGeminiError(
    Object.assign(new Error("UNAVAILABLE"), { status: 503 }),
    { elapsedMs: 500 }
  );
  assert.equal(e503.statusCode, 503);
  assert.equal(e503.errorCategory, "provider_overload");

  const eTimeout = classifyAndMapGeminiError(
    Object.assign(new Error("fetch failed"), { cause: { code: "ECONNRESET" } }),
    { elapsedMs: 300 }
  );
  assert.equal(eTimeout.statusCode, 504);
  assert.equal(eTimeout.errorCategory, "timeout_or_network_error");

  const eModel = classifyAndMapGeminiError(
    Object.assign(new Error("Model not found"), { status: 404 }),
    { elapsedMs: 60 }
  );
  assert.equal(eModel.statusCode, 400);
  assert.equal(eModel.errorCategory, "invalid_model_or_request");
});

test("Step 4B & 4D: analyze returns non-editable officialDeadline, independent personalTasks, and checklist progress", async () => {
  const { server, baseUrl } = await startTestServer({
    geminiAnalyzer: async () => ({
      status: "success",
      language: "english",
      document: {
        typeId: "pmc_property_tax",
        typeName: "PMC Property Tax Bill",
        issuingAuthority: "Pune Municipal Corporation",
      },
      title: "PMC Property Tax Bill",
      summary: "Annual property tax statement.",
      extractedFields: [{ label: "Property ID", value: "O/1/12/09062016" }],
      actionPlan: {
        steps: [
          { title: "Collect PT-3 proofs", description: "Gather 2 ID proofs." },
          { title: "Pay tax online", description: "Pay on PMC portal." },
        ],
        requiredDocuments: [
          { name: "Aadhaar Card", reason: "ID proof", whereToGet: "UIDAI", verified: true },
          { name: "Society NOC", reason: "Occupancy", whereToGet: "Society", verified: true },
        ],
        deadline: {
          date: "2026-05-31",
          displayText: "31 May 2026",
          source: "document",
        },
        consequence: "2% per month penalty after due date.",
      },
      warnings: [],
      confidence: 0.92,
      retakeGuidance: null,
    }),
  });

  try {
    const form = new FormData();
    form.append("language", "english");
    form.append(
      "file",
      new Blob([Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF")], {
        type: "application/pdf",
      }),
      "pmc.pdf"
    );

    const res = await fetch(`${baseUrl}/api/analyze`, { method: "POST", body: form });
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(body.officialDeadline.date, "2026-05-31");
    assert.equal(body.officialDeadline.isKnown, true);
    assert.equal(body.officialDeadline.source, "document");
    assert.equal(body.officialDeadline.editableByUser, false);

    assert.equal(body.personalTasks.length, 2);
    assert.equal(body.personalTasks[0].completed, false);
    assert.equal(body.personalTasks[0].dueDate, null);

    assert.equal(body.checklist.items.length, 2);
    assert.equal(body.checklist.progress.summaryText, "0 of 2 ready");
    assert.deepEqual(body.checklist.progress.missingDocuments, [
      "Aadhaar Card",
      "Society NOC",
    ]);

    // Official deadline has an all-day calendar export ready
    assert.equal(body.calendarExports.length, 1);
    assert.equal(body.calendarExports[0].kind, "official_deadline");
    assert.equal(body.calendarExports[0].isAllDay, true);
    assert.equal(body.calendarExports[0].savedToGoogleCalendar, false);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("Step 4D: checklist progress helper computes '4 of 6 ready' and missing documents", () => {
  const docs = Array.from({ length: 6 }, (_, i) => ({
    name: `Doc ${i + 1}`,
    reason: "Required",
    whereToGet: "Office",
    verified: true,
  }));
  const checklist = buildDocumentChecklist(docs);
  checklist[0].checked = true;
  checklist[1].checked = true;
  checklist[2].checked = true;
  checklist[4].checked = true;

  const progress = computeChecklistProgress(checklist);
  assert.equal(progress.total, 6);
  assert.equal(progress.readyCount, 4);
  assert.equal(progress.missingCount, 2);
  assert.equal(progress.summaryText, "4 of 6 ready");
  assert.deepEqual(progress.missingDocuments, ["Doc 4", "Doc 6"]);
});

test("Step 4C: calendar utilities handle date-only, timed Asia/Kolkata, escaping, and multiple independent events", () => {
  // Escaping
  assert.equal(
    escapeIcsText("Pay; tax, now\\fast\nLine 2"),
    "Pay\\; tax\\, now\\\\fast\\nLine 2"
  );

  // Date-only URL (all-day, no ctz, no invented time)
  const allDayUrl = buildGoogleCalendarUrl({
    title: "PMC Deadline & Rebate",
    description: "Pay online",
    date: "2026-05-31",
    time: null,
  });
  assert.match(allDayUrl, /dates=20260531%2F20260601/);
  assert.doesNotMatch(allDayUrl, /ctz=/);

  // Timed URL (Asia/Kolkata)
  const timedUrl = buildGoogleCalendarUrl({
    title: "Visit Ward Office",
    description: "Submit PT-3",
    date: "2026-05-20",
    time: "14:30",
  });
  assert.match(timedUrl, /dates=20260520T143000%2F20260520T153000/);
  assert.match(timedUrl, /ctz=Asia%2FKolkata/);

  // ICS all-day + reminder
  const allDayIcs = buildIcsContent({
    title: "Official Deadline; PMC",
    description: "Line 1, Line 2",
    date: "2026-05-31",
    time: null,
    reminderMinutesBefore: 1440,
  });
  assert.match(allDayIcs, /DTSTART;VALUE=DATE:20260531/);
  assert.match(allDayIcs, /DTEND;VALUE=DATE:20260601/);
  assert.match(allDayIcs, /SUMMARY:Official Deadline\\; PMC/);
  assert.match(allDayIcs, /DESCRIPTION:Line 1\\, Line 2/);
  assert.match(allDayIcs, /TRIGGER:-PT1440M/);

  // ICS timed Asia/Kolkata
  const timedIcs = buildIcsContent({
    title: "Visit Office",
    date: "2026-05-20",
    time: "10:15",
    reminderMinutesBefore: 30,
  });
  assert.match(timedIcs, /DTSTART;TZID=Asia\/Kolkata:20260520T101500/);
  assert.match(timedIcs, /DTEND;TZID=Asia\/Kolkata:20260520T111500/);
  assert.match(timedIcs, /TRIGGER:-PT30M/);

  // Multiple independent events (never merged)
  const events = buildCalendarExports({
    documentTitle: "PMC Property Tax",
    officialDeadline: {
      date: "2026-05-31",
      isKnown: true,
      displayText: "31 May 2026",
      source: "document",
      confidence: 0.95,
      editableByUser: false,
    },
    personalTasks: [
      {
        id: "t1",
        title: "Collect documents",
        description: "Aadhaar + NOC",
        dueDate: "2026-05-15",
        dueTime: null,
        reminderMinutesBefore: 60,
        completed: false,
      },
      {
        id: "t2",
        title: "Visit Ward Office",
        description: "Submit PT-3",
        dueDate: "2026-05-20",
        dueTime: "11:00",
        reminderMinutesBefore: 30,
        completed: false,
      },
    ],
  });

  assert.equal(events.length, 3);
  assert.equal(events[0].kind, "official_deadline");
  assert.equal(events[0].isAllDay, true);
  assert.equal(events[1].kind, "personal_task");
  assert.equal(events[1].isAllDay, true);
  assert.equal(events[2].kind, "personal_task");
  assert.equal(events[2].isAllDay, false);
  assert.equal(events[2].timezone, "Asia/Kolkata");
  assert.ok(events.every((e) => e.savedToGoogleCalendar === false));
});

test("Step 4C: POST /api/calendar/export and POST /api/calendar/ics endpoints work", async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const exportRes = await fetch(`${baseUrl}/api/calendar/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documentTitle: "MSEDCL Bill",
        officialDeadline: {
          date: "2026-12-15",
          isKnown: true,
          displayText: "15 Dec 2026",
          source: "document",
          confidence: 0.9,
          editableByUser: false,
        },
        personalTasks: [
          {
            id: "task-1",
            title: "Pay electricity bill",
            description: "Use MSEDCL WSS",
            dueDate: "2026-12-12",
            dueTime: "18:00",
            reminderMinutesBefore: 60,
            completed: false,
          },
        ],
      }),
    });
    assert.equal(exportRes.status, 200);
    const exportBody = await exportRes.json();
    assert.equal(exportBody.success, true);
    assert.equal(exportBody.count, 2);

    const icsRes = await fetch(`${baseUrl}/api/calendar/ics`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Pay electricity bill",
        description: "MSEDCL WSS",
        date: "2026-12-12",
        time: "18:00",
        reminderMinutesBefore: 30,
      }),
    });
    assert.equal(icsRes.status, 200);
    assert.match(icsRes.headers.get("content-type"), /text\/calendar/);
    const icsText = await icsRes.text();
    assert.match(icsText, /BEGIN:VCALENDAR/);
    assert.match(icsText, /DTSTART;TZID=Asia\/Kolkata:20261212T180000/);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
