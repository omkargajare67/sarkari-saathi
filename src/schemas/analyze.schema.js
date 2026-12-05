import { z } from "zod";

export const AnalyzeLanguageSchema = z.enum(["english", "marathi", "hindi"]);

export const DocumentTypeIdSchema = z.enum([
  "pmc_property_tax",
  "msedcl_electricity_bill",
  "maharashtra_traffic_echallan",
]);

export const AnalysisStatusSchema = z.enum([
  "success",
  "needs_review",
  "unsupported",
  "unreadable",
]);

export const ExtractedFieldSchema = z.object({
  label: z.string().min(1),
  value: z.string().min(1),
});

export const ActionStepSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
});

export const RequiredDocumentSchema = z.object({
  name: z.string().min(1),
  reason: z.string().min(1),
  whereToGet: z.string().min(1),
  verified: z.boolean(),
});

export const DeadlineSchema = z.object({
  date: z.string().nullable(),
  displayText: z.string().nullable(),
  source: z.enum(["document", "knowledge_base", "uncertain"]),
});

export const ActionPlanSchema = z.object({
  steps: z.array(ActionStepSchema),
  requiredDocuments: z.array(RequiredDocumentSchema),
  deadline: DeadlineSchema.nullable(),
  consequence: z.string().nullable(),
});

export const OfficialDeadlineSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  isKnown: z.boolean(),
  displayText: z.string().min(1),
  source: z.enum(["document", "knowledge_base", "unknown"]),
  confidence: z.number().min(0).max(1),
  editableByUser: z.literal(false),
});

export const PersonalTaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().nullable(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  dueTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/).nullable(),
  reminderMinutesBefore: z.number().int().positive().nullable(),
  completed: z.boolean(),
});

export const ChecklistItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  reason: z.string().min(1),
  whereToGet: z.string().min(1),
  verified: z.boolean(),
  checked: z.boolean(),
});

export const ChecklistProgressSchema = z.object({
  total: z.number().int().nonnegative(),
  readyCount: z.number().int().nonnegative(),
  missingCount: z.number().int().nonnegative(),
  summaryText: z.string().min(1),
  missingDocuments: z.array(z.string()),
});

export const CalendarExportEventSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["official_deadline", "personal_task"]),
  taskId: z.string().optional(),
  title: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/).nullable(),
  isAllDay: z.boolean(),
  timezone: z.string().min(1),
  reminderMinutesBefore: z.number().int().positive().nullable(),
  googleCalendarUrl: z.string().url(),
  icsContent: z.string().min(1),
  savedToGoogleCalendar: z.literal(false),
  notice: z.string().min(1),
});

export const GeminiAnalysisOutputSchema = z.object({
  status: AnalysisStatusSchema,
  language: AnalyzeLanguageSchema,
  document: z.object({
    typeId: DocumentTypeIdSchema.nullable(),
    typeName: z.string().min(1).nullable(),
    issuingAuthority: z.string().min(1).nullable(),
  }),
  title: z.string().min(1),
  summary: z.string().min(1),
  extractedFields: z.array(ExtractedFieldSchema),
  actionPlan: ActionPlanSchema.nullable(),
  warnings: z.array(z.string()),
  confidence: z.number().min(0).max(1),
  retakeGuidance: z.string().nullable(),
});

export const AnalyzeResponseSchema = GeminiAnalysisOutputSchema.extend({
  officialSources: z.array(z.string().url()),
  officialDeadline: OfficialDeadlineSchema,
  personalTasks: z.array(PersonalTaskSchema),
  checklist: z.object({
    items: z.array(ChecklistItemSchema),
    progress: ChecklistProgressSchema,
  }),
  calendarExports: z.array(CalendarExportEventSchema),
});

export const CalendarExportRequestSchema = z.object({
  documentTitle: z.string().trim().min(1).default("Government Document"),
  officialDeadline: OfficialDeadlineSchema.nullable().optional(),
  personalTasks: z.array(PersonalTaskSchema).default([]),
});

export const SingleIcsRequestSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().optional().default(""),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/).nullable().optional(),
  reminderMinutesBefore: z.number().int().positive().nullable().optional(),
});
