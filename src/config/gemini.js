import { GoogleGenAI } from "@google/genai";
import { env } from "./env.js";

let clientInstance = null;

export function isGeminiConfigured() {
  return Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.length > 0);
}

export function getGeminiClient() {
  if (!isGeminiConfigured()) {
    throw new Error("GEMINI_API_KEY is not configured in environment.");
  }

  if (!clientInstance) {
    clientInstance = new GoogleGenAI({
      apiKey: env.GEMINI_API_KEY,
      httpOptions: {
        timeout: env.GEMINI_PDF_TIMEOUT_MS,
        // Disable SDK's built-in 5-attempt retry so our single application retry layer controls backoff & jitter.
        retryOptions: { attempts: 1 },
      },
    });
  }

  return clientInstance;
}
