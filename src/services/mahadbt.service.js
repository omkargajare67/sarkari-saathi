import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const DEFAULT_MAHADBT_PATH = path.resolve(
  process.cwd(),
  "knowledge",
  "mahadbt_schemes.json"
);

export const MahaDbtCategorySchema = z.enum([
  "SC",
  "ST",
  "OBC",
  "VJNT",
  "SBC",
  "Open / EBC",
  "Minority",
]);

export const MahaDbtEligibilityInputSchema = z.object({
  category: MahaDbtCategorySchema,
  annualIncomeInr: z.coerce.number().min(0),
  isMaharashtraDomicile: z.boolean(),
  isPostMatricCourse: z.boolean(),
  hasAadhaarSeededBank: z.boolean().default(true),
  hasAllCertificatesReady: z.boolean().default(true),
  comfortableWithOnlineUpload: z.boolean().default(true),
});

const MahaDbtSchemeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  department: z.string().min(1),
  portalUrl: z.string().url(),
  helpline: z.string().min(1),
  overview: z.string().min(1),
  benefitsSummary: z.string().min(1),
  eligibility: z.object({
    categories: z.array(z.string().min(1)).min(1),
    maxAnnualIncomeInr: z.number().positive(),
    requiresMaharashtraDomicile: z.boolean(),
    requiresPostMatricCourse: z.boolean(),
    minAttendancePercent: z.number().int().positive(),
    requiresAadhaarSeededBank: z.boolean(),
    notes: z.string().min(1),
  }),
  formComplexity: z.object({
    level: z.enum(["Low", "Moderate", "High"]),
    score: z.number().int().min(1).max(5),
    estimatedTimeMinutes: z.number().int().positive(),
    reason: z.string().min(1),
  }),
  recommendedChannel: z.object({
    bestOption: z.string().min(1),
    reason: z.string().min(1),
    whenToUseCyberCafe: z.string().min(1),
    whenToUseOfficialCentre: z.string().min(1),
  }),
  requiredDocuments: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      categorySpecific: z.boolean(),
      whereToGet: z.string().min(1),
    })
  ),
  applicationSteps: z.array(z.string().min(1)).min(1),
  officialSourceUrls: z.array(z.string().url()).min(1),
  limitations: z.array(z.string().min(1)),
});

const MahaDbtDatasetSchema = z.object({
  portal_name: z.string().min(1),
  official_portal_url: z.string().url(),
  official_helpline: z.string().min(1),
  verified_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  upload_guidelines: z.object({
    accepted_formats: z.array(z.string()),
    typical_file_size_range: z.string(),
    note: z.string(),
  }),
  schemes: z.array(MahaDbtSchemeSchema).min(1),
});

export function loadMahaDbtSchemes(filePath = DEFAULT_MAHADBT_PATH) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`MahaDBT dataset not found at ${filePath}`);
  }
  const raw = fs.readFileSync(filePath, "utf8");
  const parsed = MahaDbtDatasetSchema.parse(JSON.parse(raw));
  return parsed;
}

export function recommendApplicationChannel(scheme, input) {
  if (!input.hasAllCertificatesReady) {
    return {
      recommendedPlace: "Official Centre (Maha-e-Seva Kendra / Setu Kendra)",
      badge: "Official Centre First",
      reason:
        "You indicated some certificates are missing or not ready. Visit an official Maha-e-Seva Kendra / Setu Kendra to obtain valid Tahsildar/SDO certificates before applying on MahaDBT.",
    };
  }

  if (!input.comfortableWithOnlineUpload || scheme.formComplexity.level === "High") {
    return {
      recommendedPlace: input.comfortableWithOnlineUpload
        ? "Self Online or Cyber Cafe / College Scholarship Desk"
        : "Cyber Cafe / College Scholarship Desk",
      badge: input.comfortableWithOnlineUpload
        ? "Self Online (Verify NCL/Validity)"
        : "Cyber Cafe / College Desk",
      reason: input.comfortableWithOnlineUpload
        ? `${scheme.name} has ${scheme.formComplexity.level} complexity (${scheme.formComplexity.reason}). You can apply online yourself, or use your College Scholarship Desk to double-check scans.`
        : "Since you prefer help with scanning/resizing PDFs (15 KB–256 KB) and form entry, a Cyber Cafe or your College Scholarship Desk can prevent blurry-scan rejections.",
    };
  }

  return {
    recommendedPlace: "Self Online (mahadbt.maharashtra.gov.in)",
    badge: "Self Online",
    reason:
      "You have your certificates ready and are comfortable with online uploads. Applying directly on mahadbt.maharashtra.gov.in is fastest and avoids third-party typing mistakes.",
  };
}

export function checkMahaDbtEligibility(
  rawInput,
  filePath = DEFAULT_MAHADBT_PATH
) {
  const input = MahaDbtEligibilityInputSchema.parse(rawInput);
  const dataset = loadMahaDbtSchemes(filePath);

  const results = dataset.schemes.map((scheme) => {
    const reasons = [];
    let hardFail = false;
    let conditional = false;

    const categoryMatch = scheme.eligibility.categories.includes(input.category);
    if (!categoryMatch) {
      hardFail = true;
      reasons.push(
        `Category mismatch: scheme is for ${scheme.eligibility.categories.join("/")} (selected: ${input.category}).`
      );
    } else {
      reasons.push(`Category matches (${input.category}).`);
    }

    if (scheme.eligibility.requiresMaharashtraDomicile && !input.isMaharashtraDomicile) {
      hardFail = true;
      reasons.push("Requires Maharashtra State Domicile.");
    } else {
      reasons.push("Maharashtra Domicile requirement satisfied.");
    }

    if (scheme.eligibility.requiresPostMatricCourse && !input.isPostMatricCourse) {
      hardFail = true;
      reasons.push("Requires admission to a recognized post-matric course.");
    } else {
      reasons.push("Post-matric course requirement satisfied.");
    }

    if (input.annualIncomeInr > scheme.eligibility.maxAnnualIncomeInr) {
      hardFail = true;
      reasons.push(
        `Annual income Rs. ${input.annualIncomeInr.toLocaleString("en-IN")} exceeds ceiling of Rs. ${scheme.eligibility.maxAnnualIncomeInr.toLocaleString("en-IN")}.`
      );
    } else {
      reasons.push(
        `Annual income is within limit (<= Rs. ${scheme.eligibility.maxAnnualIncomeInr.toLocaleString("en-IN")}).`
      );
    }

    if (scheme.eligibility.requiresAadhaarSeededBank && !input.hasAadhaarSeededBank) {
      conditional = true;
      reasons.push(
        "Action needed: Bank account must be NPCI Aadhaar-seeded before DBT payout."
      );
    }

    if (!input.hasAllCertificatesReady) {
      conditional = true;
      reasons.push(
        "Action needed: Obtain missing Domicile/Income/Caste/NCL certificates before final submission."
      );
    }

    const eligibilityStatus = hardFail
      ? "not_eligible"
      : conditional
        ? "conditionally_eligible"
        : "eligible";

    return {
      scheme,
      eligibilityStatus,
      reasons,
      channelRecommendation: recommendApplicationChannel(scheme, input),
    };
  });

  // Sort eligible first, then conditionally_eligible, then not_eligible
  const rank = { eligible: 0, conditionally_eligible: 1, not_eligible: 2 };
  results.sort((a, b) => rank[a.eligibilityStatus] - rank[b.eligibilityStatus]);

  return {
    portalName: dataset.portal_name,
    portalUrl: dataset.official_portal_url,
    helpline: dataset.official_helpline,
    verifiedOn: dataset.verified_on,
    uploadGuidelines: dataset.upload_guidelines,
    results,
  };
}
