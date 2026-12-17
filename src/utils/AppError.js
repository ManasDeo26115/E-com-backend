/**
 * Custom operational error class with an explicit HTTP status code.
 */
class AppError extends Error {
  /**
   * @param {string} message - Human-readable error message.
   * @param {number} statusCode - HTTP status code (e.g., 400, 401, 403, 404, 409).
   * @param {Array<object>} [errors] - Optional structured validation error details.
   */
  constructor(message, statusCode = 500, errors = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.isOperational = true;
    if (errors) {
      this.errors = errors;
    }
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
