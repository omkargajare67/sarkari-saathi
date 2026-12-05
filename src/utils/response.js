export function sendSuccess(res, payload, statusCode = 200) {
  return res.status(statusCode).json({
    success: true,
    ...payload,
  });
}

export function sendError(res, message, statusCode = 500) {
  return res.status(statusCode).json({
    success: false,
    error: message,
  });
}
