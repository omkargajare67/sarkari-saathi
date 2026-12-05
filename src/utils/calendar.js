import crypto from "node:crypto";

export const DEFAULT_TIMEZONE = "Asia/Kolkata";
const DEFAULT_DURATION_MINUTES = 60;

function isValidIsoDate(dateStr) {
  return typeof dateStr === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
}

function isValidTime(timeStr) {
  return typeof timeStr === "string" && /^([01]\d|2[0-3]):([0-5]\d)$/.test(timeStr);
}

function addDaysToIsoDate(dateStr, days) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yyyy = String(dt.getUTCFullYear()).padStart(4, "0");
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function addMinutesToDateTime(dateStr, timeStr, minutesToAdd) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, min] = timeStr.split(":").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, hh, min + minutesToAdd));
  const yyyy = String(dt.getUTCFullYear()).padStart(4, "0");
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  const outH = String(dt.getUTCHours()).padStart(2, "0");
  const outM = String(dt.getUTCMinutes()).padStart(2, "0");
  return {
    dateCompact: `${yyyy}${mm}${dd}`,
    timeCompact: `${outH}${outM}00`,
  };
}

export function escapeIcsText(text) {
  if (text === null || text === undefined) return "";
  return String(text)
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

export function buildGoogleCalendarUrl({
  title,
  description = "",
  date,
  time = null,
  durationMinutes = DEFAULT_DURATION_MINUTES,
  timezone = DEFAULT_TIMEZONE,
}) {
  if (!isValidIsoDate(date)) {
    throw new Error("Valid YYYY-MM-DD date is required for Google Calendar URL.");
  }

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    details: description,
  });

  if (isValidTime(time)) {
    const startCompact = `${date.replace(/-/g, "")}T${time.replace(":", "")}00`;
    const end = addMinutesToDateTime(date, time, durationMinutes);
    const endCompact = `${end.dateCompact}T${end.timeCompact}`;
    params.set("dates", `${startCompact}/${endCompact}`);
    params.set("ctz", timezone);
  } else {
    const startCompact = date.replace(/-/g, "");
    const endCompact = addDaysToIsoDate(date, 1).replace(/-/g, "");
    params.set("dates", `${startCompact}/${endCompact}`);
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildIcsContent({
  uid = `${crypto.randomUUID()}@sarkari-saathi.local`,
  title,
  description = "",
  date,
  time = null,
  durationMinutes = DEFAULT_DURATION_MINUTES,
  reminderMinutesBefore = null,
  timezone = DEFAULT_TIMEZONE,
}) {
  if (!isValidIsoDate(date)) {
    throw new Error("Valid YYYY-MM-DD date is required for ICS generation.");
  }

  const nowStamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sarkari Saathi//Civic Document Assistant//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(uid)}`,
    `DTSTAMP:${nowStamp}`,
    `SUMMARY:${escapeIcsText(title)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
  ];

  if (isValidTime(time)) {
    const startCompact = `${date.replace(/-/g, "")}T${time.replace(":", "")}00`;
    const end = addMinutesToDateTime(date, time, durationMinutes);
    const endCompact = `${end.dateCompact}T${end.timeCompact}`;
    lines.push(`DTSTART;TZID=${timezone}:${startCompact}`);
    lines.push(`DTEND;TZID=${timezone}:${endCompact}`);
  } else {
    const startCompact = date.replace(/-/g, "");
    const endCompact = addDaysToIsoDate(date, 1).replace(/-/g, "");
    lines.push(`DTSTART;VALUE=DATE:${startCompact}`);
    lines.push(`DTEND;VALUE=DATE:${endCompact}`);
  }

  if (
    typeof reminderMinutesBefore === "number" &&
    Number.isFinite(reminderMinutesBefore) &&
    reminderMinutesBefore > 0
  ) {
    lines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText(title)}`,
      `TRIGGER:-PT${Math.round(reminderMinutesBefore)}M`,
      "END:VALARM"
    );
  }

  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n");
}

export function buildCalendarExports({
  documentTitle = "Government Document",
  officialDeadline = null,
  personalTasks = [],
  defaultDeadlineReminderMinutes = 1440,
}) {
  const events = [];

  if (officialDeadline?.isKnown && isValidIsoDate(officialDeadline.date)) {
    const title = `Official Deadline: ${documentTitle}`;
    const description = [
      officialDeadline.displayText || "Official government deadline.",
      `Source: ${officialDeadline.source}`,
      "Note: Verify details on the official government portal before taking action.",
    ].join("\n");

    events.push({
      id: "official-deadline",
      kind: "official_deadline",
      title,
      date: officialDeadline.date,
      time: null,
      isAllDay: true,
      timezone: DEFAULT_TIMEZONE,
      reminderMinutesBefore: defaultDeadlineReminderMinutes,
      googleCalendarUrl: buildGoogleCalendarUrl({
        title,
        description,
        date: officialDeadline.date,
        time: null,
      }),
      icsContent: buildIcsContent({
        uid: `official-deadline-${officialDeadline.date}@sarkari-saathi.local`,
        title,
        description,
        date: officialDeadline.date,
        time: null,
        reminderMinutesBefore: defaultDeadlineReminderMinutes,
      }),
      savedToGoogleCalendar: false,
      notice: "Open the Google Calendar link or import the .ics file to save this event.",
    });
  }

  for (const task of personalTasks) {
    if (!task || !isValidIsoDate(task.dueDate)) {
      continue;
    }

    const isAllDay = !isValidTime(task.dueTime);
    const title = `${task.title} (${documentTitle})`;
    const description = [
      task.description || "Personal task for government document.",
      `Task ID: ${task.id}`,
      "Created by Sarkari Saathi planning helper.",
    ].join("\n");

    events.push({
      id: `task-${task.id}`,
      kind: "personal_task",
      taskId: task.id,
      title,
      date: task.dueDate,
      time: isAllDay ? null : task.dueTime,
      isAllDay,
      timezone: DEFAULT_TIMEZONE,
      reminderMinutesBefore: task.reminderMinutesBefore ?? null,
      googleCalendarUrl: buildGoogleCalendarUrl({
        title,
        description,
        date: task.dueDate,
        time: isAllDay ? null : task.dueTime,
      }),
      icsContent: buildIcsContent({
        uid: `task-${task.id}-${task.dueDate}@sarkari-saathi.local`,
        title,
        description,
        date: task.dueDate,
        time: isAllDay ? null : task.dueTime,
        reminderMinutesBefore: task.reminderMinutesBefore ?? null,
      }),
      savedToGoogleCalendar: false,
      notice: "Open the Google Calendar link or import the .ics file to save this event.",
    });
  }

  return events;
}
