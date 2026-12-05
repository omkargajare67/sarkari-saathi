import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

export const IMAGE_ANALYSIS_TIMEOUT = 180000;
export const PDF_ANALYSIS_TIMEOUT = 240000;
export const DEFAULT_VISION_TIMEOUT = 30000;

const EnvSchema = z.object({
  GEMINI_API_KEY: z.string().trim().min(1).optional(),
  GEMINI_MODEL: z.string().trim().min(1).default("gemini-3.8-flash"),
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.string().trim().default("development"),
  CORS_ORIGIN: z.string().trim().default("*"),
  GEMINI_IMAGE_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(IMAGE_ANALYSIS_TIMEOUT),
  GEMINI_PDF_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(PDF_ANALYSIS_TIMEOUT),
  GOOGLE_CLOUD_PROJECT: z.string().trim().optional(),
  GOOGLE_APPLICATION_CREDENTIALS: z.string().trim().optional(),
  GOOGLE_CLOUD_VISION_API_KEY: z.string().trim().min(1).optional(),
  ENABLE_VISION_OCR: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  VISION_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(DEFAULT_VISION_TIMEOUT),
});

const parsed = EnvSchema.safeParse({
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || undefined,
  GEMINI_MODEL: process.env.GEMINI_MODEL || undefined,
  PORT: process.env.PORT || undefined,
  NODE_ENV: process.env.NODE_ENV || undefined,
  CORS_ORIGIN: process.env.CORS_ORIGIN || undefined,
  GEMINI_IMAGE_TIMEOUT_MS: process.env.GEMINI_IMAGE_TIMEOUT_MS || undefined,
  GEMINI_PDF_TIMEOUT_MS: process.env.GEMINI_PDF_TIMEOUT_MS || undefined,
  GOOGLE_CLOUD_PROJECT: process.env.GOOGLE_CLOUD_PROJECT || undefined,
  GOOGLE_APPLICATION_CREDENTIALS:
    process.env.GOOGLE_APPLICATION_CREDENTIALS || undefined,
  GOOGLE_CLOUD_VISION_API_KEY:
    process.env.GOOGLE_CLOUD_VISION_API_KEY || undefined,
  ENABLE_VISION_OCR: process.env.ENABLE_VISION_OCR || undefined,
  VISION_TIMEOUT_MS: process.env.VISION_TIMEOUT_MS || undefined,
});

if (!parsed.success) {
  throw new Error("Invalid environment configuration.");
}

export const env = Object.freeze(parsed.data);

export function getAnalysisTimeoutMs(mimeType) {
  return mimeType === "application/pdf"
    ? env.GEMINI_PDF_TIMEOUT_MS
    : env.GEMINI_IMAGE_TIMEOUT_MS;
}
