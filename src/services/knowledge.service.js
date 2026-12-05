import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const ImportantFieldSchema = z.object({
  field_name: z.string().min(1),
  description: z.string().min(1),
});

const RequiredDocumentGroupSchema = z.object({
  purpose: z.string().min(1),
  documents: z.array(z.string().min(1)).min(1),
});

export const DocumentKnowledgeSchema = z.object({
  document_type: z.string().min(1),
  issuing_authority: z.string().min(1),
  recognition_phrases: z.array(z.string().min(1)).min(1),
  important_fields: z.array(ImportantFieldSchema).min(1),
  document_meaning: z.string().min(1),
  citizen_action_steps: z.array(z.string().min(1)).min(1),
  required_documents: z.array(RequiredDocumentGroupSchema).min(1),
  where_to_obtain_documents: z.array(z.string().min(1)).min(1),
  deadline_rules: z.record(z.string(), z.string()),
  penalty_rules: z.record(z.string(), z.string()),
  official_payment_channels: z.array(z.string().min(1)).min(1),
  official_contact_details: z.record(z.string(), z.string()),
  official_source_urls: z.array(z.string().url()).min(1),
  verified_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  limitations: z.array(z.string().min(1)),
});

const DEFAULT_KNOWLEDGE_DIR = path.resolve(
  process.cwd(),
  "knowledge",
  "document_types"
);

function extractUnverifiedMarkers(data) {
  const unverified = [...data.limitations];
  for (const [key, val] of Object.entries(data.deadline_rules)) {
    if (/unverified|discrepancy|time-sensitive/i.test(val)) {
      unverified.push(`deadline_rules.${key}: ${val}`);
    }
  }
  for (const [key, val] of Object.entries(data.penalty_rules)) {
    if (/unverified|discrepancy|verify/i.test(val)) {
      unverified.push(`penalty_rules.${key}: ${val}`);
    }
  }
  return unverified;
}

export function loadKnowledgeBase(knowledgeDir = DEFAULT_KNOWLEDGE_DIR) {
  const categories = [];
  const errors = [];

  if (!fs.existsSync(knowledgeDir)) {
    return {
      loaded: false,
      categories,
      errors: [`Knowledge directory not found: ${knowledgeDir}`],
    };
  }

  let files = [];
  try {
    files = fs
      .readdirSync(knowledgeDir)
      .filter((name) => name.toLowerCase().endsWith(".json"))
      .sort();
  } catch (err) {
    return {
      loaded: false,
      categories,
      errors: [`Failed to read knowledge directory: ${err.message}`],
    };
  }

  for (const fileName of files) {
    const filePath = path.join(knowledgeDir, fileName);
    const id = path.basename(fileName, ".json");

    try {
      const raw = fs.readFileSync(filePath, "utf8");
      const json = JSON.parse(raw);
      const parsed = DocumentKnowledgeSchema.safeParse(json);

      if (!parsed.success) {
        errors.push(`${fileName}: Schema validation failed`);
        continue;
      }

      const data = parsed.data;
      categories.push({
        id,
        fileName,
        data,
        verification: {
          verified_on: data.verified_on,
          official_source_urls: data.official_source_urls,
          unverified_or_caution_notes: extractUnverifiedMarkers(data),
        },
      });
    } catch (err) {
      errors.push(`${fileName}: ${err.message}`);
    }
  }

  return {
    loaded: categories.length > 0,
    categories,
    errors,
  };
}

export function getDocumentTypesSummary(knowledgeDir = DEFAULT_KNOWLEDGE_DIR) {
  const kb = loadKnowledgeBase(knowledgeDir);
  return {
    loaded: kb.loaded,
    count: kb.categories.length,
    errors: kb.errors,
    documentTypes: kb.categories.map((cat) => ({
      id: cat.id,
      document_type: cat.data.document_type,
      issuing_authority: cat.data.issuing_authority,
      verified_on: cat.verification.verified_on,
      official_source_urls: cat.verification.official_source_urls,
      limitations_count: cat.data.limitations.length,
      limitations: cat.data.limitations,
      recognition_phrases_count: cat.data.recognition_phrases.length,
      important_fields_count: cat.data.important_fields.length,
    })),
  };
}
