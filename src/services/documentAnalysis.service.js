import {
  AnalyzeLanguageSchema,
  AnalyzeResponseSchema,
  GeminiAnalysisOutputSchema,
} from "../schemas/analyze.schema.js";
import { buildCalendarExports } from "../utils/calendar.js";
import {
  buildDocumentChecklist,
  computeChecklistProgress,
} from "../utils/checklist.js";
import { buildStarterPersonalTasks } from "../utils/tasks.js";
import { analyzeDocumentWithGemini } from "./gemini.service.js";
import { loadKnowledgeBase } from "./knowledge.service.js";
import { extractTextWithVision } from "./visionOcr.service.js";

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

function buildOfficialDeadline(actionPlan, overallConfidence) {
  const rawDeadline = actionPlan?.deadline ?? null;
  const rawDate = rawDeadline?.date ?? null;
  const isIsoDate =
    typeof rawDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rawDate);

  if (!rawDeadline || !isIsoDate || rawDeadline.source === "uncertain") {
    return {
      date: null,
      isKnown: false,
      displayText:
        rawDeadline?.displayText || "Unknown — no official deadline found",
      source: "unknown",
      confidence: rawDeadline ? Math.min(overallConfidence, 0.5) : 0,
      editableByUser: false,
    };
  }

  return {
    date: rawDate,
    isKnown: true,
    displayText: rawDeadline.displayText || rawDate,
    source: rawDeadline.source,
    confidence: overallConfidence,
    editableByUser: false,
  };
}

export async function analyzeUploadedDocument({
  buffer,
  mimeType,
  language,
  requestId,
  geminiAnalyzer = analyzeDocumentWithGemini,
  knowledgeLoader = loadKnowledgeBase,
  ocrExtractor = extractTextWithVision,
}) {
  const normalizedLanguage = AnalyzeLanguageSchema.parse(language);
  const kb = knowledgeLoader();

  if (!kb.loaded || kb.categories.length === 0) {
    const err = new Error("Government document knowledge base is unavailable.");
    err.statusCode = 500;
    throw err;
  }

  const knowledgeContext = buildKnowledgeContext(kb.categories);

  let rawModelResult = await geminiAnalyzer({
    buffer,
    mimeType,
    language: normalizedLanguage,
    knowledgeContext,
    requestId,
  });

  let parsedModel = GeminiAnalysisOutputSchema.safeParse(rawModelResult);
  if (!parsedModel.success) {
    const err = new Error("Gemini analysis output failed schema validation.");
    err.statusCode = 422;
    err.errorCategory = "invalid_model_output";
    throw err;
  }

  let usedOcrFallback = false;
  if (
    parsedModel.data.status === "unreadable" &&
    mimeType !== "application/pdf" &&
    typeof ocrExtractor === "function"
  ) {
    const ocrResult = await ocrExtractor({ buffer, mimeType });
    if (ocrResult?.ok && !ocrResult.isEmpty && ocrResult.text.trim().length >= 20) {
      rawModelResult = await geminiAnalyzer({
        buffer,
        mimeType,
        language: normalizedLanguage,
        knowledgeContext,
        ocrText: ocrResult.text,
        requestId,
      });
      const fallbackParsed = GeminiAnalysisOutputSchema.safeParse(rawModelResult);
      if (fallbackParsed.success) {
        parsedModel = fallbackParsed;
        usedOcrFallback = true;
      }
    }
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
    err.errorCategory = "invalid_model_output";
    throw err;
  }

  const groundedActionPlan = matchedCategory ? output.actionPlan : null;
  const officialDeadline = buildOfficialDeadline(
    groundedActionPlan,
    output.confidence
  );
  const personalTasks = groundedActionPlan
    ? buildStarterPersonalTasks(groundedActionPlan.steps)
    : [];
  const checklistItems = groundedActionPlan
    ? buildDocumentChecklist(groundedActionPlan.requiredDocuments)
    : [];
  const checklist = {
    items: checklistItems,
    progress: computeChecklistProgress(checklistItems),
  };
  const calendarExports = buildCalendarExports({
    documentTitle: output.title,
    officialDeadline,
    personalTasks,
  });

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
    actionPlan: groundedActionPlan,
    warnings: usedOcrFallback
      ? [...output.warnings, "Analyzed using Cloud Vision OCR fallback."]
      : output.warnings,
    officialSources: matchedCategory
      ? matchedCategory.verification.official_source_urls
      : [],
    officialDeadline,
    personalTasks,
    checklist,
    calendarExports,
  };

  const finalValidation = AnalyzeResponseSchema.safeParse(groundedPayload);
  if (!finalValidation.success) {
    const err = new Error("Final grounded response failed schema validation.");
    err.statusCode = 422;
    err.errorCategory = "invalid_model_output";
    throw err;
  }

  return finalValidation.data;
}
