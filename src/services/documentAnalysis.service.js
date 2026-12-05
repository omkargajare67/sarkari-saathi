import {
  AnalyzeLanguageSchema,
  AnalyzeResponseSchema,
  GeminiAnalysisOutputSchema,
} from "../schemas/analyze.schema.js";
import { analyzeDocumentWithGemini } from "./gemini.service.js";
import { loadKnowledgeBase } from "./knowledge.service.js";

/**
 * Builds a compact knowledge-base payload preserving verified procedures,
 * required documents, deadlines, penalties, contacts, and unverified caveats
 * while omitting verbose field descriptions to reduce prompt token overhead.
 */
export function buildKnowledgeContext(categories) {
  return categories.map((cat) => ({
    typeId: cat.id,
    document_type: cat.data.document_type,
    issuing_authority: cat.data.issuing_authority,
    recognition_phrases: cat.data.recognition_phrases,
    citizen_action_steps: cat.data.citizen_action_steps,
    required_documents: cat.data.required_documents,
    where_to_obtain_documents: cat.data.where_to_obtain_documents,
    deadline_rules: cat.data.deadline_rules,
    penalty_rules: cat.data.penalty_rules,
    official_payment_channels: cat.data.official_payment_channels,
    official_contact_details: cat.data.official_contact_details,
    limitations_and_unverified: cat.verification.unverified_or_caution_notes,
  }));
}

export async function analyzeUploadedDocument({
  buffer,
  mimeType,
  language,
  requestId,
  geminiAnalyzer = analyzeDocumentWithGemini,
  knowledgeLoader = loadKnowledgeBase,
}) {
  const normalizedLanguage = AnalyzeLanguageSchema.parse(language);
  const kb = knowledgeLoader();

  if (!kb.loaded || kb.categories.length === 0) {
    const err = new Error("Government document knowledge base is unavailable.");
    err.statusCode = 500;
    throw err;
  }

  const knowledgeContext = buildKnowledgeContext(kb.categories);

  const rawModelResult = await geminiAnalyzer({
    buffer,
    mimeType,
    language: normalizedLanguage,
    knowledgeContext,
    requestId,
  });

  const parsedModel = GeminiAnalysisOutputSchema.safeParse(rawModelResult);
  if (!parsedModel.success) {
    const err = new Error("Gemini analysis output failed schema validation.");
    err.statusCode = 422;
    throw err;
  }

  const output = parsedModel.data;
  const isSupportedMatch =
    (output.status === "success" || output.status === "needs_review") &&
    output.document.typeId !== null;

  const matchedCategory = isSupportedMatch
    ? kb.categories.find((c) => c.id === output.document.typeId) ?? null
    : null;

  if (isSupportedMatch && !matchedCategory) {
    const err = new Error("Gemini returned an unrecognized document category.");
    err.statusCode = 422;
    throw err;
  }

  const groundedPayload = {
    ...output,
    language: normalizedLanguage,
    document: matchedCategory
      ? {
          typeId: matchedCategory.id,
          typeName: output.document.typeName ?? matchedCategory.data.document_type,
          issuingAuthority:
            output.document.issuingAuthority ??
            matchedCategory.data.issuing_authority,
        }
      : {
          typeId: null,
          typeName: null,
          issuingAuthority: null,
        },
    actionPlan: matchedCategory ? output.actionPlan : null,
    officialSources: matchedCategory
      ? matchedCategory.verification.official_source_urls
      : [],
  };

  const finalValidation = AnalyzeResponseSchema.safeParse(groundedPayload);
  if (!finalValidation.success) {
    const err = new Error("Final grounded response failed schema validation.");
    err.statusCode = 422;
    throw err;
  }

  return finalValidation.data;
}
