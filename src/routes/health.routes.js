import { Router } from "express";
import { env } from "../config/env.js";
import { isGeminiConfigured } from "../config/gemini.js";
import { getDocumentTypesSummary } from "../services/knowledge.service.js";
import { sendSuccess } from "../utils/response.js";

const router = Router();

router.get("/health", (_req, res) => {
  const kbSummary = getDocumentTypesSummary();

  return sendSuccess(res, {
    project: "Sarkari Saathi",
    backend: "running",
    gemini: {
      apiKeyPresent: isGeminiConfigured(),
      authVerified: false,
      model: env.GEMINI_MODEL,
    },
    knowledgeBase: {
      loaded: kbSummary.loaded,
      documentTypes: kbSummary.count,
    },
  });
});

export default router;
