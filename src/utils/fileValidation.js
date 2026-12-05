export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const SUPPORTED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

/**
 * Detects actual file format from magic bytes rather than trusting browser MIME type.
 * Returns canonical MIME type string or null if unsupported/corrupted.
 */
export function detectFileSignature(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // WEBP: "RIFF" at 0..3 and "WEBP" at 8..11
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  // PDF: "%PDF-" at start
  if (buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "application/pdf";
  }

  return null;
}

export function validateUploadedFile(file) {
  if (!file) {
    const err = new Error("Document file is required (field: 'file').");
    err.statusCode = 400;
    throw err;
  }

  if (!Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    const err = new Error("Uploaded file is empty or unreadable.");
    err.statusCode = 400;
    throw err;
  }

  if (file.size > MAX_FILE_SIZE_BYTES || file.buffer.length > MAX_FILE_SIZE_BYTES) {
    const err = new Error("Uploaded file exceeds the 10 MB maximum size limit.");
    err.statusCode = 413;
    throw err;
  }

  const detectedMime = detectFileSignature(file.buffer);
  if (!detectedMime || !SUPPORTED_MIME_TYPES.has(detectedMime)) {
    const err = new Error(
      "Unsupported or corrupted file format. Supported formats: JPEG, PNG, WEBP, PDF."
    );
    err.statusCode = 415;
    throw err;
  }

  return {
    detectedMime,
    size: file.buffer.length,
  };
}
