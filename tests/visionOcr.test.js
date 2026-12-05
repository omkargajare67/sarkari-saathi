import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { extractTextWithVision } from "../src/services/visionOcr.service.js";

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

const VALID_PDF_BYTES = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF");

function startTestServer(options = {}) {
  const app = createApp(options);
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

test("Vision OCR: returns extracted text and confidence on success", async () => {
  const mockClient = {
    async documentTextDetection() {
      return [
        {
          fullTextAnnotation: {
            text: "Pune Municipal Corporation Property Tax Bill",
            pages: [{ blocks: [{ confidence: 0.92 }, { confidence: 0.88 }] }],
          },
        },
      ];
    },
  };

  const res = await extractTextWithVision({
    buffer: VALID_PNG_BYTES,
    mimeType: "image/png",
    client: mockClient,
  });

  assert.equal(res.ok, true);
  assert.equal(res.isEmpty, false);
  assert.equal(res.text, "Pune Municipal Corporation Property Tax Bill");
  assert.equal(res.confidence, 0.9);
});

test("Vision OCR: handles empty OCR output cleanly", async () => {
  const mockClient = {
    async documentTextDetection() {
      return [{ fullTextAnnotation: { text: "   ", pages: [] } }];
    },
  };

  const res = await extractTextWithVision({
    buffer: VALID_PNG_BYTES,
    mimeType: "image/png",
    client: mockClient,
  });

  assert.equal(res.ok, true);
  assert.equal(res.isEmpty, true);
  assert.equal(res.text, "");
});

test("Vision OCR: classifies auth/permission, quota, and timeout errors safely", async () => {
  const authRes = await extractTextWithVision({
    buffer: VALID_PNG_BYTES,
    mimeType: "image/png",
    client: {
      async documentTextDetection() {
        throw Object.assign(new Error("Could not load the default credentials"), {
          code: 16,
        });
      },
    },
  });
  assert.equal(authRes.ok, false);
  assert.equal(authRes.errorCategory, "vision_auth_or_permission_error");

  const quotaRes = await extractTextWithVision({
    buffer: VALID_PNG_BYTES,
    mimeType: "image/png",
    client: {
      async documentTextDetection() {
        throw Object.assign(new Error("RESOURCE_EXHAUSTED"), { code: 8 });
      },
    },
  });
  assert.equal(quotaRes.ok, false);
  assert.equal(quotaRes.errorCategory, "vision_quota_or_rate_limit");

  const timeoutRes = await extractTextWithVision({
    buffer: VALID_PNG_BYTES,
    mimeType: "image/png",
    timeoutMs: 15,
    client: {
      async documentTextDetection() {
        await new Promise((r) => setTimeout(r, 100));
        return [{}];
      },
    },
  });
  assert.equal(timeoutRes.ok, false);
  assert.equal(timeoutRes.errorCategory, "vision_timeout_or_network_error");
});

test("Vision OCR: skips PDF buffers cleanly", async () => {
  const res = await extractTextWithVision({
    buffer: VALID_PDF_BYTES,
    mimeType: "application/pdf",
  });
  assert.equal(res.ok, false);
  assert.equal(res.skipped, true);
  assert.equal(res.errorCategory, "vision_unsupported_format");
});

test("OCR fallback integration: retries once with ocrText when image is unreadable, and skips OCR when readable", async () => {
  let geminiCalls = 0;
  let ocrCalls = 0;

  const { server, baseUrl } = await startTestServer({
    ocrExtractor: async () => {
      ocrCalls += 1;
      return {
        ok: true,
        isEmpty: false,
        text: "MAHAVITARAN MSEDCL Consumer No 170001234567 Bill Amount Rs 1450",
        confidence: 0.91,
      };
    },
    geminiAnalyzer: async ({ ocrText }) => {
      geminiCalls += 1;
      if (!ocrText) {
        return {
          status: "unreadable",
          language: "english",
          document: { typeId: null, typeName: null, issuingAuthority: null },
          title: "Unreadable",
          summary: "Blurry image.",
          extractedFields: [],
          actionPlan: null,
          warnings: [],
          confidence: 0.2,
          retakeGuidance: "Upload a clearer photo.",
        };
      }
      return {
        status: "success",
        language: "english",
        document: {
          typeId: "msedcl_electricity_bill",
          typeName: "MSEDCL Electricity Bill",
          issuingAuthority: "MSEDCL (Mahavitaran)",
        },
        title: "Your MSEDCL Electricity Bill",
        summary: "Extracted via OCR fallback.",
        extractedFields: [{ label: "Consumer Number", value: "170001234567" }],
        actionPlan: {
          steps: [{ title: "Pay online", description: "Pay via WSS portal." }],
          requiredDocuments: [],
          deadline: null,
          consequence: null,
        },
        warnings: [],
        confidence: 0.85,
        retakeGuidance: null,
      };
    },
  });

  try {
    const form = new FormData();
    form.append("language", "english");
    form.append("file", new Blob([VALID_PNG_BYTES], { type: "image/png" }), "blur.png");

    const res = await fetch(`${baseUrl}/api/analyze`, { method: "POST", body: form });
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(ocrCalls, 1);
    assert.equal(geminiCalls, 2);
    assert.equal(body.status, "success");
    assert.equal(body.document.typeId, "msedcl_electricity_bill");
    assert.ok(body.warnings.some((w) => /Cloud Vision OCR fallback/i.test(w)));
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("OCR fallback integration: does NOT call Vision OCR when primary Gemini call succeeds", async () => {
  let ocrCalls = 0;

  const { server, baseUrl } = await startTestServer({
    ocrExtractor: async () => {
      ocrCalls += 1;
      return { ok: true, isEmpty: false, text: "unused" };
    },
    geminiAnalyzer: async () => ({
      status: "success",
      language: "english",
      document: {
        typeId: "maharashtra_traffic_echallan",
        typeName: "Maharashtra Traffic e-Challan",
        issuingAuthority: "Maharashtra Traffic Police",
      },
      title: "Traffic e-Challan",
      summary: "Pending traffic challan.",
      extractedFields: [{ label: "Challan No", value: "MH12-001" }],
      actionPlan: {
        steps: [{ title: "Verify & Pay", description: "Check official portal." }],
        requiredDocuments: [],
        deadline: null,
        consequence: null,
      },
      warnings: [],
      confidence: 0.96,
      retakeGuidance: null,
    }),
  });

  try {
    const form = new FormData();
    form.append("language", "english");
    form.append("file", new Blob([VALID_PNG_BYTES], { type: "image/png" }), "clear.png");

    const res = await fetch(`${baseUrl}/api/analyze`, { method: "POST", body: form });
    assert.equal(res.status, 200);
    assert.equal(ocrCalls, 0);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
