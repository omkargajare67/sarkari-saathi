import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";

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

test("GET /api/health returns expected health payload", async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(body.success, true);
    assert.equal(body.project, "Sarkari Saathi");
    assert.equal(body.backend, "running");
    assert.equal(typeof body.gemini.apiKeyPresent, "boolean");
    assert.equal(body.gemini.authVerified, false);
    assert.equal(typeof body.gemini.model, "string");
    assert.deepEqual(body.knowledgeBase, {
      loaded: true,
      documentTypes: 3,
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("GET /api/document-types returns supported categories and metadata", async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/document-types`);
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(body.success, true);
    assert.equal(body.loaded, true);
    assert.equal(body.count, 3);
    assert.equal(body.documentTypes.length, 3);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Unknown route returns 404 JSON error", async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(res.status, 404);
    const body = await res.json();

    assert.equal(body.success, false);
    assert.equal(body.error, "Route not found.");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
