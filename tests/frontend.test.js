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

test("Frontend static assets (/, /styles.css, /app.js) are served cleanly", async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get("content-type"), /text\/html/);
    const html = await htmlRes.text();
    assert.match(html, /Sarkari Saathi/);

    const cssRes = await fetch(`${baseUrl}/styles.css`);
    assert.equal(cssRes.status, 200);
    assert.match(cssRes.headers.get("content-type"), /text\/css/);

    const jsRes = await fetch(`${baseUrl}/app.js`);
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers.get("content-type"), /javascript/);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
