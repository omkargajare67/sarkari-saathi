import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createApp } from "../src/app.js";
import { loadKnowledgeBase } from "../src/services/knowledge.service.js";

const VALID_PDF_BYTES = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF");
const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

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

function buildFormData({ buffer, filename = "sample.pdf", mimeType = "application/pdf", language = "english" } = {}) {
  const form = new FormData();
  if (language !== undefined) {
    form.append("language", language);
  }
  if (buffer !== undefined) {
    const blob = new Blob([buffer], { type: mimeType });
    form.append("file", blob, filename);
  }
  return form;
}

function makeSupportedMockResponse(language = "english", typeId = "pmc_property_tax") {
  return {
    status: "success",
    language,
    document: {
      typeId,
      typeName: "PMC Property Tax Bill",
      issuingAuthority: "Pune Municipal Corporation",
    },
    title: `[${language}] PMC Property Tax Bill`,
    summary: `Summary in ${language}`,
    extractedFields: [
      { label: "Property ID", value: "O/1/12/09062016" },
      { label: "Due Date", value: "Unclear" },
    ],
    actionPlan: {
      steps: [
        {
          title: "Verify Property ID",
          description: "Check Property ID on propertytax.punecorporation.org.",
        },
      ],
      requiredDocuments: [
        {
          name: "Form PT-3",
          reason: "For 40% rebate in residential taxable value.",
          whereToGet: "propertytax.punecorporation.org",
          verified: true,
        },
      ],
      deadline: {
        date: null,
        displayText: "Verify current-year PMC circular.",
        source: "uncertain",
      },
      consequence: "2% monthly penalty after due date.",
    },
    warnings: ["Annual rebate cutoff is time-sensitive."],
    confidence: 0.94,
    retakeGuidance: null,
  };
}

test("1. Missing document upload returns 400", async () => {
  const { server, baseUrl } = await startTestServer({
    geminiAnalyzer: async () => makeSupportedMockResponse(),
  });
  try {
    const form = buildFormData({ language: "english" });
    const res = await fetch(`${baseUrl}/api/analyze`, { method: "POST", body: form });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("2. Invalid file format (spoofed MIME type) returns 415", async () => {
  const { server, baseUrl } = await startTestServer({
    geminiAnalyzer: async () => makeSupportedMockResponse(),
  });
  try {
    const fakePdf = Buffer.from("This is plain text pretending to be a PDF");
    const form = buildFormData({
      buffer: fakePdf,
      filename: "fake.pdf",
      mimeType: "application/pdf",
      language: "english",
    });
    const res = await fetch(`${baseUrl}/api/analyze`, { method: "POST", body: form });
    assert.equal(res.status, 415);
    const body = await res.json();
    assert.equal(body.success, false);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("3. File exceeding 10 MB limit returns 413", async () => {
  const { server, baseUrl } = await startTestServer({
    geminiAnalyzer: async () => makeSupportedMockResponse(),
  });
  try {
    const oversized = Buffer.alloc(10 * 1024 * 1024 + 1024, 0x00);
    VALID_PDF_BYTES.copy(oversized, 0);
    const form = buildFormData({
      buffer: oversized,
      filename: "huge.pdf",
      mimeType: "application/pdf",
      language: "english",
    });
    const res = await fetch(`${baseUrl}/api/analyze`, { method: "POST", body: form });
    assert.equal(res.status, 413);
    const body = await res.json();
    assert.equal(body.success, false);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("4. Invalid language returns 400", async () => {
  const { server, baseUrl } = await startTestServer({
    geminiAnalyzer: async () => makeSupportedMockResponse(),
  });
  try {
    const form = buildFormData({
      buffer: VALID_PNG_BYTES,
      filename: "bill.png",
      mimeType: "image/png",
      language: "french",
    });
    const res = await fetch(`${baseUrl}/api/analyze`, { method: "POST", body: form });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("5 & 9. Supported document classification attaches actual KB officialSources", async () => {
  const kb = loadKnowledgeBase();
  const pmcEntry = kb.categories.find((c) => c.id === "pmc_property_tax");

  const { server, baseUrl } = await startTestServer({
    geminiAnalyzer: async ({ mimeType, language }) => {
      assert.equal(mimeType, "application/pdf");
      return makeSupportedMockResponse(language, "pmc_property_tax");
    },
  });
  try {
    const form = buildFormData({
      buffer: VALID_PDF_BYTES,
      filename: "pmc.pdf",
      mimeType: "application/pdf",
      language: "english",
    });
    const res = await fetch(`${baseUrl}/api/analyze`, { method: "POST", body: form });
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(body.status, "success");
    assert.equal(body.document.typeId, "pmc_property_tax");
    assert.deepEqual(body.officialSources, pmcEntry.verification.official_source_urls);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("6. Unsupported document returns unsupported status with null actionPlan and empty officialSources", async () => {
  const { server, baseUrl } = await startTestServer({
    geminiAnalyzer: async ({ language }) => ({
      status: "unsupported",
      language,
      document: { typeId: null, typeName: null, issuingAuthority: null },
      title: "Unsupported Document",
      summary: "This document does not belong to supported categories.",
      extractedFields: [],
      actionPlan: {
        steps: [{ title: "Should be stripped", description: "Should be null" }],
        requiredDocuments: [],
        deadline: null,
        consequence: null,
      },
      warnings: [],
      confidence: 0.9,
      retakeGuidance: null,
    }),
  });
  try {
    const form = buildFormData({
      buffer: VALID_PNG_BYTES,
      filename: "menu.png",
      mimeType: "image/png",
      language: "english",
    });
    const res = await fetch(`${baseUrl}/api/analyze`, { method: "POST", body: form });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, "unsupported");
    assert.equal(body.actionPlan, null);
    assert.deepEqual(body.officialSources, []);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("7. Unreadable document returns unreadable status with retakeGuidance and null actionPlan", async () => {
  const { server, baseUrl } = await startTestServer({
    geminiAnalyzer: async ({ language }) => ({
      status: "unreadable",
      language,
      document: { typeId: null, typeName: null, issuingAuthority: null },
      title: "Unreadable Document",
      summary: "The uploaded image is too blurry to read.",
      extractedFields: [],
      actionPlan: null,
      warnings: ["Image is blurry."],
      confidence: 0.2,
      retakeGuidance: "Please upload a clear, well-lit photo of the full document.",
    }),
  });
  try {
    const form = buildFormData({
      buffer: VALID_PNG_BYTES,
      filename: "blurry.png",
      mimeType: "image/png",
      language: "english",
    });
    const res = await fetch(`${baseUrl}/api/analyze`, { method: "POST", body: form });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, "unreadable");
    assert.equal(body.actionPlan, null);
    assert.ok(body.retakeGuidance);
    assert.deepEqual(body.officialSources, []);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("8. Invalid Gemini JSON/schema response returns 422", async () => {
  const { server, baseUrl } = await startTestServer({
    geminiAnalyzer: async () => ({ unexpected: "shape" }),
  });
  try {
    const form = buildFormData({
      buffer: VALID_PDF_BYTES,
      filename: "doc.pdf",
      mimeType: "application/pdf",
      language: "english",
    });
    const res = await fetch(`${baseUrl}/api/analyze`, { method: "POST", body: form });
    assert.equal(res.status, 422);
    const body = await res.json();
    assert.equal(body.success, false);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("10. Supports english, marathi, and hindi language selection", async () => {
  const { server, baseUrl } = await startTestServer({
    geminiAnalyzer: async ({ language }) =>
      makeSupportedMockResponse(language, "msedcl_electricity_bill"),
  });
  try {
    for (const lang of ["english", "marathi", "hindi"]) {
      const form = buildFormData({
        buffer: VALID_PDF_BYTES,
        filename: "bill.pdf",
        mimeType: "application/pdf",
        language: lang,
      });
      const res = await fetch(`${baseUrl}/api/analyze`, { method: "POST", body: form });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.language, lang);
      assert.match(body.title, new RegExp(lang));
    }
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("11. No uploaded files are stored permanently in workspace", async () => {
  const beforeEntries = new Set(fs.readdirSync(process.cwd()));
  const { server, baseUrl } = await startTestServer({
    geminiAnalyzer: async ({ language }) => makeSupportedMockResponse(language),
  });
  try {
    const form = buildFormData({
      buffer: VALID_PNG_BYTES,
      filename: "unique-upload-check-12345.png",
      mimeType: "image/png",
      language: "english",
    });
    const res = await fetch(`${baseUrl}/api/analyze`, { method: "POST", body: form });
    assert.equal(res.status, 200);

    const afterEntries = fs.readdirSync(process.cwd());
    assert.deepEqual([...beforeEntries].sort(), afterEntries.sort());
    assert.equal(
      fs.existsSync(path.join(process.cwd(), "unique-upload-check-12345.png")),
      false
    );
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("12. Maps Gemini 429, 502, and 504 errors cleanly", async () => {
  for (const code of [429, 502, 504]) {
    const { server, baseUrl } = await startTestServer({
      geminiAnalyzer: async () => {
        const err = new Error(`Simulated ${code} error`);
        err.statusCode = code;
        throw err;
      },
    });
    try {
      const form = buildFormData({
        buffer: VALID_PDF_BYTES,
        filename: "doc.pdf",
        mimeType: "application/pdf",
        language: "english",
      });
      const res = await fetch(`${baseUrl}/api/analyze`, { method: "POST", body: form });
      assert.equal(res.status, code);
      const body = await res.json();
      assert.equal(body.success, false);
    } finally {
      await new Promise((r) => server.close(r));
    }
  }
});
