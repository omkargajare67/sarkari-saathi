import vision from "@google-cloud/vision";
import { env } from "../config/env.js";
import { detectFileSignature } from "../utils/fileValidation.js";

const SUPPORTED_VISION_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

let visionClient = null;

export function getVisionClient() {
  if (!visionClient) {
    visionClient = new vision.ImageAnnotatorClient(
      env.GOOGLE_CLOUD_PROJECT
        ? { projectId: env.GOOGLE_CLOUD_PROJECT }
        : undefined
    );
  }
  return visionClient;
}

export function isVisionOcrConfigured() {
  return Boolean(
    env.ENABLE_VISION_OCR &&
      (env.GOOGLE_APPLICATION_CREDENTIALS ||
        env.GOOGLE_CLOUD_VISION_API_KEY ||
        process.env.K_SERVICE)
  );
}

export function classifyVisionError(err) {
  const code = err?.code;
  const msg = String(err?.message ?? "");

  if (
    code === 16 ||
    code === 7 ||
    /UNAUTHENTICATED|PERMISSION_DENIED|Could not load the default credentials/i.test(
      msg
    )
  ) {
    return {
      category: "vision_auth_or_permission_error",
      message: "Cloud Vision OCR credentials or permissions are not configured.",
    };
  }

  if (code === 8 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg)) {
    return {
      category: "vision_quota_or_rate_limit",
      message: "Cloud Vision OCR quota or rate limit exceeded.",
    };
  }

  if (
    code === 4 ||
    err?.name === "AbortError" ||
    /DEADLINE_EXCEEDED|timed out|ETIMEDOUT|ECONNRESET/i.test(msg)
  ) {
    return {
      category: "vision_timeout_or_network_error",
      message: "Cloud Vision OCR request timed out or failed due to network error.",
    };
  }

  if (code === 3 || /INVALID_ARGUMENT|Bad image data/i.test(msg)) {
    return {
      category: "vision_invalid_image",
      message: "Cloud Vision OCR could not decode the uploaded image.",
    };
  }

  return {
    category: "vision_service_error",
    message: "Cloud Vision OCR encountered an unexpected service error.",
  };
}

/**
 * Extracts text from an uploaded image buffer using Google Cloud Vision OCR.
 * Never logs raw document text or personal information.
 */
export async function extractTextWithVision({
  buffer,
  mimeType,
  timeoutMs = env.VISION_TIMEOUT_MS,
  client = null,
}) {
  if (!env.ENABLE_VISION_OCR) {
    return {
      ok: false,
      skipped: true,
      errorCategory: "vision_disabled",
      text: "",
    };
  }

  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return {
      ok: false,
      skipped: false,
      errorCategory: "vision_invalid_image",
      text: "",
    };
  }

  const detectedMime = mimeType || detectFileSignature(buffer);
  if (!detectedMime || !SUPPORTED_VISION_IMAGE_MIMES.has(detectedMime)) {
    return {
      ok: false,
      skipped: true,
      errorCategory: "vision_unsupported_format",
      text: "",
    };
  }

  if (
    !client &&
    !env.GOOGLE_APPLICATION_CREDENTIALS &&
    !env.GOOGLE_CLOUD_VISION_API_KEY &&
    !process.env.K_SERVICE
  ) {
    return {
      ok: false,
      skipped: true,
      errorCategory: "vision_auth_or_permission_error",
      errorMessage: "Cloud Vision OCR credentials are not configured.",
      text: "",
    };
  }

  if (!client && !env.GOOGLE_APPLICATION_CREDENTIALS && !process.env.K_SERVICE && env.GOOGLE_CLOUD_VISION_API_KEY) {
    try {
      const restRes = await fetch("https://vision.googleapis.com/v1/images:annotate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": env.GOOGLE_CLOUD_VISION_API_KEY,
        },
        body: JSON.stringify({
          requests: [
            {
              image: { content: buffer.toString("base64") },
              features: [{ type: "DOCUMENT_TEXT_DETECTION" }],
            },
          ],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      const restBody = await restRes.json().catch(() => null);
      if (!restRes.ok) {
        const err = new Error(restBody?.error?.message || `HTTP ${restRes.status}`);
        err.code = restRes.status === 429 ? 8 : restRes.status === 401 || restRes.status === 403 ? 7 : 13;
        const classified = classifyVisionError(err);
        return {
          ok: false,
          skipped: false,
          errorCategory: classified.category,
          errorMessage: classified.message,
          text: "",
        };
      }

      const fullText = (
        restBody?.responses?.[0]?.fullTextAnnotation?.text ?? ""
      ).trim();
      return {
        ok: true,
        isEmpty: fullText.length === 0,
        text: fullText,
        pageCount: restBody?.responses?.[0]?.fullTextAnnotation?.pages?.length ?? 0,
        confidence: null,
      };
    } catch (err) {
      const classified = classifyVisionError(err);
      return {
        ok: false,
        skipped: false,
        errorCategory: classified.category,
        errorMessage: classified.message,
        text: "",
      };
    }
  }

  const activeClient = client || getVisionClient();

  let timer = null;
  try {
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error(`Cloud Vision OCR timed out after ${timeoutMs}ms`);
        err.name = "AbortError";
        reject(err);
      }, timeoutMs);
    });

    const [result] = await Promise.race([
      activeClient.documentTextDetection({
        image: { content: buffer },
      }),
      timeoutPromise,
    ]);

    const fullText = (result?.fullTextAnnotation?.text ?? "").trim();
    const pages = result?.fullTextAnnotation?.pages ?? [];
    const blockConfidences = [];
    for (const page of pages) {
      for (const block of page.blocks ?? []) {
        if (typeof block.confidence === "number") {
          blockConfidences.push(block.confidence);
        }
      }
    }
    const avgConfidence =
      blockConfidences.length > 0
        ? Number(
            (
              blockConfidences.reduce((a, b) => a + b, 0) /
              blockConfidences.length
            ).toFixed(3)
          )
        : null;

    if (!fullText) {
      return {
        ok: true,
        isEmpty: true,
        text: "",
        pageCount: pages.length,
        confidence: avgConfidence,
      };
    }

    return {
      ok: true,
      isEmpty: false,
      text: fullText,
      pageCount: pages.length,
      confidence: avgConfidence,
    };
  } catch (err) {
    const classified = classifyVisionError(err);
    return {
      ok: false,
      skipped: false,
      errorCategory: classified.category,
      errorMessage: classified.message,
      text: "",
    };
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}
