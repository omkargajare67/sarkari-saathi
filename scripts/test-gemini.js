import { env } from "../src/config/env.js";
import { isGeminiConfigured } from "../src/config/gemini.js";
import { testGeminiConnection } from "../src/services/gemini.service.js";

const TIMEOUT_MS = 60000;

async function main() {
  console.log("Sarkari Saathi");
  console.log(
    `[1/3] Checking environment... API key present: ${isGeminiConfigured()}, Model: ${env.GEMINI_MODEL}`
  );

  if (!isGeminiConfigured()) {
    console.log("Gemini connection: FAILED");
    console.error("Error: GEMINI_API_KEY is missing in .env");
    process.exitCode = 1;
    return;
  }

  console.log(
    `[2/3] Sending minimal prompt to Gemini (${TIMEOUT_MS / 1000}s timeout)...`
  );
  const startedAt = Date.now();
  const progressTimer = setInterval(() => {
    const elapsed = Math.round((Date.now() - startedAt) / 1000);
    console.log(`... waiting for Gemini response (${elapsed}s elapsed)`);
  }, 10000);

  try {
    const result = await testGeminiConnection(TIMEOUT_MS);
    console.log("[3/3] Response received from Gemini.");
    console.log(`Gemini connection: ${result.ok ? "SUCCESS" : "FAILED"}`);
    console.log(`Selected model: ${result.model}`);
    console.log(`Response preview: ${result.responsePreview}`);
  } catch (err) {
    console.log("[3/3] Gemini request ended with error.");
    console.log("Gemini connection: FAILED");
    console.error(err instanceof Error ? err.message : "Unknown error");
    process.exitCode = 1;
  } finally {
    clearInterval(progressTimer);
  }
}

main();
