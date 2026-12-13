export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required", details?: unknown) {
    super(401, "UNAUTHORIZED", message, details);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = "Forbidden",
    code = "FORBIDDEN",
    details?: unknown,
  ) {
    super(403, code, message, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found", details?: unknown) {
    super(404, "NOT_FOUND", message, details);
  }
}

export class BadRequestError extends AppError {
  constructor(
    message = "Invalid request",
    code = "VALIDATION_ERROR",
    details?: unknown,
  ) {
    super(400, code, message, details);
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource conflict", details?: unknown) {
    super(409, "CONFLICT", message, details);
  }
}

export function mapSupabaseError(
  error: { code?: string; message?: string; details?: string } | null,
  fallbackMessage = "Database operation failed",
): AppError {
  if (!error) {
    return new AppError(500, "INTERNAL_ERROR", fallbackMessage);
  }

  switch (error.code) {
    case "PGRST116":
      return new NotFoundError("Resource not found");
    case "23505":
      return new ConflictError("Resource already exists", error.details);
    case "23503":
      return new BadRequestError(
        "Referenced resource does not exist",
        "FOREIGN_KEY_VIOLATION",
        error.details,
      );
    case "23514":
      return new BadRequestError(
        error.message || "Constraint validation failed",
        "CHECK_VIOLATION",
        error.details,
      );
    case "22P02":
      return new BadRequestError(
        "Invalid identifier or input format",
        "INVALID_INPUT",
      );
    case "42501":
      return new ForbiddenError(
        error.message || "Permission denied",
        "FORBIDDEN",
      );
    default:
      return new AppError(
        500,
        "DATABASE_ERROR",
        error.message || fallbackMessage,
      );
  }
}
