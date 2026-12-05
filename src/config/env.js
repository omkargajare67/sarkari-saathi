import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

export const IMAGE_ANALYSIS_TIMEOUT = 180000;
export const PDF_ANALYSIS_TIMEOUT = 240000;

const EnvSchema = z.object({
  GEMINI_API_KEY: z.string().trim().min(1).optional(),
  GEMINI_MODEL: z.string().trim().min(1).default("gemini-3.8-flash"),
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.string().trim().default("development"),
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
});

const parsed = EnvSchema.safeParse({
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || undefined,
  GEMINI_MODEL: process.env.GEMINI_MODEL || undefined,
  PORT: process.env.PORT || undefined,
  NODE_ENV: process.env.NODE_ENV || undefined,
  GEMINI_IMAGE_TIMEOUT_MS: process.env.GEMINI_IMAGE_TIMEOUT_MS || undefined,
  GEMINI_PDF_TIMEOUT_MS: process.env.GEMINI_PDF_TIMEOUT_MS || undefined,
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
