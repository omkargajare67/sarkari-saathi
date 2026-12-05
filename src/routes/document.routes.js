import crypto from "node:crypto";
import { Router } from "express";
import { handleSingleDocumentUpload } from "../middleware/upload.middleware.js";
import { AnalyzeLanguageSchema } from "../schemas/analyze.schema.js";
import { analyzeUploadedDocument } from "../services/documentAnalysis.service.js";
import { getDocumentTypesSummary } from "../services/knowledge.service.js";
import { createConcurrencyLimiter } from "../utils/concurrencyLimiter.js";
import { validateUploadedFile } from "../utils/fileValidation.js";
import { sendSuccess } from "../utils/response.js";

export function createDocumentRouter(options = {}) {
  const router = Router();
  const {
    geminiAnalyzer,
    knowledgeLoader,
    concurrencyLimiter = createConcurrencyLimiter(1),
  } = options;

  router.get("/document-types", (_req, res) => {
    const summary = getDocumentTypesSummary();

    return sendSuccess(res, {
      loaded: summary.loaded,
      count: summary.count,
      documentTypes: summary.documentTypes,
    });
  });

  router.post("/analyze", handleSingleDocumentUpload, async (req, res, next) => {
    const requestId = crypto.randomUUID();
    let lockAcquired = false;

    try {
      const rawLanguage =
        typeof req.body?.language === "string"
          ? req.body.language.trim().toLowerCase()
          : "";

      const parsedLang = AnalyzeLanguageSchema.safeParse(rawLanguage);
      if (!parsedLang.success) {
        const err = new Error(
          "Invalid or missing language. Supported values: english, marathi, hindi."
        );
        err.statusCode = 400;
        throw err;
      }

      const { detectedMime } = validateUploadedFile(req.file);

      if (!concurrencyLimiter.tryAcquire()) {
        const busyErr = new Error(
          "Another document analysis is currently in progress. Please retry shortly."
        );
        busyErr.statusCode = 429;
        busyErr.retryAfter = 10;
        throw busyErr;
      }
      lockAcquired = true;

      const result = await analyzeUploadedDocument({
        buffer: req.file.buffer,
        mimeType: detectedMime,
        language: parsedLang.data,
        requestId,
        geminiAnalyzer,
        knowledgeLoader,
      });

      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    } finally {
      if (lockAcquired) {
        concurrencyLimiter.release();
      }
      if (req.file && Buffer.isBuffer(req.file.buffer)) {
        req.file.buffer = Buffer.alloc(0);
      }
    }
  });

  return router;
}

export default createDocumentRouter();
