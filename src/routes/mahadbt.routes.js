import { Router } from "express";
import {
  checkMahaDbtEligibility,
  loadMahaDbtSchemes,
  MahaDbtEligibilityInputSchema,
} from "../services/mahadbt.service.js";
import { sendSuccess } from "../utils/response.js";

const router = Router();

router.get("/mahadbt/schemes", (_req, res, next) => {
  try {
    const dataset = loadMahaDbtSchemes();
    return sendSuccess(res, {
      portalName: dataset.portal_name,
      portalUrl: dataset.official_portal_url,
      helpline: dataset.official_helpline,
      verifiedOn: dataset.verified_on,
      uploadGuidelines: dataset.upload_guidelines,
      count: dataset.schemes.length,
      schemes: dataset.schemes,
    });
  } catch (err) {
    return next(err);
  }
});

router.post("/mahadbt/eligibility-check", (req, res, next) => {
  try {
    const parsed = MahaDbtEligibilityInputSchema.safeParse(req.body);
    if (!parsed.success) {
      const err = new Error("Invalid eligibility check input.");
      err.statusCode = 400;
      throw err;
    }

    const report = checkMahaDbtEligibility(parsed.data);
    return sendSuccess(res, report);
  } catch (err) {
    return next(err);
  }
});

export default router;
