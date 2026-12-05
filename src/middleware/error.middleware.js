import { sendError } from "../utils/response.js";

export function notFoundHandler(_req, res) {
  return sendError(res, "Route not found.", 404);
}

export function errorHandler(err, _req, res, _next) {
  const statusCode =
    typeof err?.statusCode === "number" && err.statusCode >= 400
      ? err.statusCode
      : 500;

  if (err?.retryAfter) {
    res.set("Retry-After", String(err.retryAfter));
  }

  const message =
    statusCode < 500 && err?.message
      ? err.message
      : statusCode >= 500 && err?.statusCode && err?.message
        ? err.message
        : "Internal server error.";

  const payload = {
    success: false,
    error: message,
  };

  if (err?.errorCategory) {
    payload.errorCategory = err.errorCategory;
  }

  if (err?.safeDetails && typeof err.safeDetails === "object") {
    payload.details = err.safeDetails;
  }

  return res.status(statusCode).json(payload);
}
