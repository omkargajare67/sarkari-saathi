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
});
