import fs from "node:fs";
import path from "node:path";
import { analyzeUploadedDocument } from "../src/services/documentAnalysis.service.js";
import { validateUploadedFile } from "../src/utils/fileValidation.js";

const DEFAULT_SAMPLE = path.resolve(
  process.cwd(),
  "knowledge",
  "sample_documents",
  "pmc_pt3_form_marathi.pdf"
);

async function main() {
  const filePath = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_SAMPLE;
  const language = (process.argv[3] || "english").trim().toLowerCase();

  if (!fs.existsSync(filePath)) {
    console.error(`Sample file not found: ${filePath}`);
    process.exitCode = 1;
    return;
  }

  const buffer = fs.readFileSync(filePath);
  const { detectedMime } = validateUploadedFile({
    buffer,
    size: buffer.length,
  });

  console.log("Sarkari Saathi — Live Document Analysis Test");
  console.log(`File: ${path.basename(filePath)} (${detectedMime}, ${buffer.length} bytes)`);
  console.log(`Language: ${language}`);
  console.log("Sending to Gemini (60s timeout)...");

  const startedAt = Date.now();
  const timer = setInterval(() => {
    const elapsed = Math.round((Date.now() - startedAt) / 1000);
    console.log(`... waiting (${elapsed}s elapsed)`);
  }, 10000);

  try {
    const result = await analyzeUploadedDocument({
      buffer,
      mimeType: detectedMime,
      language,
    });
    console.log(JSON.stringify(result, null, 2));
  } finally {
    clearInterval(timer);
  }
}

main().catch((err) => {
  console.error("Analysis failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
