export function buildDocumentChecklist(requiredDocuments = []) {
  return requiredDocuments.map((doc, idx) => ({
    id: `doc-${idx + 1}`,
    name: doc.name,
    reason: doc.reason,
    whereToGet: doc.whereToGet,
    verified: Boolean(doc.verified),
    checked: false,
  }));
}

export function computeChecklistProgress(items = []) {
  const total = items.length;
  const readyCount = items.filter((item) => Boolean(item.checked)).length;
  const missingDocuments = items
    .filter((item) => !item.checked)
    .map((item) => item.name);

  return {
    total,
    readyCount,
    missingCount: total - readyCount,
    summaryText: `${readyCount} of ${total} ready`,
    missingDocuments,
  };
}
