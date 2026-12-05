import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import {
  getAnalysisTimeoutMs,
  IMAGE_ANALYSIS_TIMEOUT,
  PDF_ANALYSIS_TIMEOUT,
} from "../src/config/env.js";
import { executeWithRetry } from "../src/services/gemini.service.js";
import { createConcurrencyLimiter } from "../src/utils/concurrencyLimiter.js";

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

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

function makeSuccessPayload() {
  return {
    status: "success",
    language: "english",
    document: {
      typeId: "pmc_property_tax",
      typeName: "PMC Property Tax Bill",
      issuingAuthority: "Pune Municipal Corporation",
    },
    title: "PMC Property Tax Bill",
    summary: "Summary",
    extractedFields: [{ label: "Property ID", value: "O/1/12/09062016" }],
    actionPlan: {
      steps: [{ title: "Pay", description: "Pay online." }],
      requiredDocuments: [],
      deadline: null,
      consequence: null,
    },
    warnings: [],
    confidence: 0.95,
    retakeGuidance: null,
  };
}

function makeForm() {
  const form = new FormData();
  form.append("language", "english");
  form.append("file", new Blob([VALID_PNG_BYTES], { type: "image/png" }), "doc.png");
  return form;
}

test("Timeout config: 180s for images and 240s for PDFs", () => {
  assert.equal(IMAGE_ANALYSIS_TIMEOUT, 180000);
  assert.equal(PDF_ANALYSIS_TIMEOUT, 240000);
  assert.equal(getAnalysisTimeoutMs("image/jpeg"), 180000);
  assert.equal(getAnalysisTimeoutMs("image/png"), 180000);
  assert.equal(getAnalysisTimeoutMs("image/webp"), 180000);
  assert.equal(getAnalysisTimeoutMs("application/pdf"), 240000);
});

test("Retry layer: temporary 503 errors use controlled exponential backoff up to 2 retries", async () => {
  let attempts = 0;
  const delays = [];

  const result = await executeWithRetry({
    timeoutMs: 5000,
    maxRetries: 2,
    sleepFn: async (ms) => {
      delays.push(ms);
    },
    randomFn: () => 0.5,
    operation: async () => {
      attempts += 1;
      if (attempts <= 2) {
        const err = new Error("Service Unavailable");
        err.status = 503;
        throw err;
      }
      return "ok";
    },
  });

  assert.equal(result, "ok");
  assert.equal(attempts, 3);
  assert.deepEqual(delays, [1250, 2250]);
});

test("Retry layer: 429 errors respect Retry-After header", async () => {
  let attempts = 0;
  const delays = [];

  const result = await executeWithRetry({
    timeoutMs: 5000,
    maxRetries: 2,
    sleepFn: async (ms) => {
      delays.push(ms);
    },
    operation: async () => {
      attempts += 1;
      if (attempts === 1) {
        const err = new Error("Rate limited");
        err.status = 429;
        err.headers = new Headers({ "Retry-After": "4" });
        throw err;
      }
      return "ok";
    },
  });

  assert.equal(result, "ok");
  assert.equal(attempts, 2);
  assert.deepEqual(delays, [4000]);
});

test("Retry layer: does NOT retry 400, 401, 403, 422, or client timeout AbortError", async () => {
  for (const status of [400, 401, 403, 422]) {
    let attempts = 0;
    await assert.rejects(
      () =>
        executeWithRetry({
          timeoutMs: 5000,
          maxRetries: 2,
          sleepFn: async () => {},
          operation: async () => {
            attempts += 1;
            const err = new Error(`HTTP ${status}`);
            err.status = status;
            if (status === 422) err.statusCode = 422;
            throw err;
          },
        }),
      () => true
    );
    assert.equal(attempts, 1, `Status ${status} should not be retried`);
  }

  let timeoutAttempts = 0;
  await assert.rejects(
    () =>
      executeWithRetry({
        timeoutMs: 20,
        maxRetries: 2,
        sleepFn: async () => {},
        operation: async (controller) => {
          timeoutAttempts += 1;
          await new Promise((_res, rej) => {
            controller.signal.addEventListener("abort", () => {
              const e = new Error("Aborted");
              e.name = "AbortError";
              rej(e);
            });
          });
        },
      }),
    (err) => err.statusCode === 504
  );
  assert.equal(timeoutAttempts, 1, "Client timeout must not be retried");
});

test("Concurrency limiter: rejects second request with 429 + Retry-After, keeps /api/health unblocked, and invokes Gemini once", async () => {
  let releaseFirst;
  const firstStarted = new Promise((res) => {
    releaseFirst = res;
  });
  let finishFirst;
  const holdFirst = new Promise((res) => {
    finishFirst = res;
  });

  let geminiCalls = 0;
  const limiter = createConcurrencyLimiter(1);

  const { server, baseUrl } = await startTestServer({
    concurrencyLimiter: limiter,
    geminiAnalyzer: async () => {
      geminiCalls += 1;
      releaseFirst();
      await holdFirst;
      return makeSuccessPayload();
    },
  });

  try {
    const req1 = fetch(`${baseUrl}/api/analyze`, { method: "POST", body: makeForm() });
    await firstStarted;

    // Health endpoint remains available and unblocked
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);

    // Second concurrent analyze request is rejected immediately with 429 + Retry-After
    const req2 = await fetch(`${baseUrl}/api/analyze`, { method: "POST", body: makeForm() });
    assert.equal(req2.status, 429);
    assert.ok(req2.headers.get("retry-after"));

    finishFirst();
    const res1 = await req1;
    assert.equal(res1.status, 200);
    assert.equal(geminiCalls, 1);
    assert.equal(limiter.getActiveCount(), 0);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("Concurrency lock is released after timeout/error so subsequent requests succeed", async () => {
  let callIndex = 0;
  const limiter = createConcurrencyLimiter(1);

  const { server, baseUrl } = await startTestServer({
    concurrencyLimiter: limiter,
    geminiAnalyzer: async () => {
      callIndex += 1;
      if (callIndex === 1) {
        const err = new Error("Timed out");
        err.statusCode = 504;
        throw err;
      }
      return makeSuccessPayload();
    },
  });

  try {
    const res1 = await fetch(`${baseUrl}/api/analyze`, { method: "POST", body: makeForm() });
    assert.equal(res1.status, 504);
    assert.equal(limiter.getActiveCount(), 0);

    const res2 = await fetch(`${baseUrl}/api/analyze`, { method: "POST", body: makeForm() });
    assert.equal(res2.status, 200);
    assert.equal(limiter.getActiveCount(), 0);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
