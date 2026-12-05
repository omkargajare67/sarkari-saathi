import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import {
  checkMahaDbtEligibility,
  loadMahaDbtSchemes,
} from "../src/services/mahadbt.service.js";

function startTestServer() {
  const app = createApp();
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${address.port}`,
      });
    });
  });
}

test("MahaDBT dataset loads and validates all 6 official schemes", () => {
  const data = loadMahaDbtSchemes();
  assert.equal(data.official_helpline, "022-49150800");
  assert.equal(data.schemes.length, 6);
  for (const s of data.schemes) {
    assert.ok(s.requiredDocuments.length >= 6);
    assert.ok(s.formComplexity.level);
    assert.ok(s.recommendedChannel.bestOption);
  }
});

test("MahaDBT eligibility check matches category, income cap, and recommends Official Centre when certificates missing", () => {
  const report = checkMahaDbtEligibility({
    category: "OBC",
    annualIncomeInr: 450000,
    isMaharashtraDomicile: true,
    isPostMatricCourse: true,
    hasAadhaarSeededBank: true,
    hasAllCertificatesReady: false,
    comfortableWithOnlineUpload: true,
  });

  const obc = report.results.find((r) => r.scheme.id === "obc_post_matric");
  assert.equal(obc.eligibilityStatus, "conditionally_eligible");
  assert.match(obc.channelRecommendation.recommendedPlace, /Official Centre/i);

  const sc = report.results.find((r) => r.scheme.id === "sc_post_matric");
  assert.equal(sc.eligibilityStatus, "not_eligible");
});

test("MahaDBT eligibility check recommends Cyber Cafe when user is not comfortable scanning PDFs", () => {
  const report = checkMahaDbtEligibility({
    category: "Open / EBC",
    annualIncomeInr: 350000,
    isMaharashtraDomicile: true,
    isPostMatricCourse: true,
    hasAadhaarSeededBank: true,
    hasAllCertificatesReady: true,
    comfortableWithOnlineUpload: false,
  });

  const ebc = report.results.find((r) => r.scheme.id === "ebc_shahu_maharaj");
  assert.equal(ebc.eligibilityStatus, "eligible");
  assert.match(ebc.channelRecommendation.recommendedPlace, /Cyber Cafe/i);
});

test("GET /api/mahadbt/schemes and POST /api/mahadbt/eligibility-check endpoints work", async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const schemesRes = await fetch(`${baseUrl}/api/mahadbt/schemes`);
    assert.equal(schemesRes.status, 200);
    const schemesBody = await schemesRes.json();
    assert.equal(schemesBody.success, true);
    assert.equal(schemesBody.count, 6);

    const checkRes = await fetch(`${baseUrl}/api/mahadbt/eligibility-check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "SC",
        annualIncomeInr: 180000,
        isMaharashtraDomicile: true,
        isPostMatricCourse: true,
        hasAadhaarSeededBank: true,
        hasAllCertificatesReady: true,
        comfortableWithOnlineUpload: true,
      }),
    });
    assert.equal(checkRes.status, 200);
    const checkBody = await checkRes.json();
    assert.equal(checkBody.success, true);
    assert.equal(checkBody.results[0].scheme.id, "sc_post_matric");
    assert.equal(checkBody.results[0].eligibilityStatus, "eligible");
    assert.match(checkBody.results[0].channelRecommendation.recommendedPlace, /Self Online/i);

    const badRes = await fetch(`${baseUrl}/api/mahadbt/eligibility-check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: "INVALID" }),
    });
    assert.equal(badRes.status, 400);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
