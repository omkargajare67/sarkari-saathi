import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  getDocumentTypesSummary,
  loadKnowledgeBase,
} from "../src/services/knowledge.service.js";

test("loads and validates all 3 official document knowledge files", () => {
  const kb = loadKnowledgeBase();

  assert.equal(kb.loaded, true);
  assert.equal(kb.errors.length, 0);
  assert.equal(kb.categories.length, 3);

  const ids = kb.categories.map((c) => c.id);
  assert.deepEqual(ids, [
    "maharashtra_traffic_echallan",
    "msedcl_electricity_bill",
    "pmc_property_tax",
  ]);

  for (const cat of kb.categories) {
    assert.ok(cat.verification.verified_on);
    assert.ok(cat.verification.official_source_urls.length > 0);
    assert.ok(Array.isArray(cat.verification.unverified_or_caution_notes));
  }
});

test("handles missing knowledge directory gracefully", () => {
  const missingDir = path.join(os.tmpdir(), `missing-kb-${Date.now()}`);
  const kb = loadKnowledgeBase(missingDir);

  assert.equal(kb.loaded, false);
  assert.equal(kb.categories.length, 0);
  assert.ok(kb.errors.length > 0);
});

test("handles malformed JSON file gracefully without crashing", () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "kb-malformed-"));
  try {
    fs.writeFileSync(path.join(tempDir, "broken.json"), "{ invalid json", "utf8");
    const kb = loadKnowledgeBase(tempDir);

    assert.equal(kb.loaded, false);
    assert.equal(kb.categories.length, 0);
    assert.equal(kb.errors.length, 1);
    assert.match(kb.errors[0], /broken\.json/);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("getDocumentTypesSummary returns metadata for all loaded categories", () => {
  const summary = getDocumentTypesSummary();
  assert.equal(summary.loaded, true);
  assert.equal(summary.count, 3);
  assert.equal(summary.documentTypes.length, 3);
  for (const item of summary.documentTypes) {
    assert.ok(item.id);
    assert.ok(item.document_type);
    assert.ok(item.issuing_authority);
    assert.ok(item.verified_on);
    assert.ok(Array.isArray(item.official_source_urls));
    assert.ok(Array.isArray(item.limitations));
  }
});
