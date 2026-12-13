import type {
  ErrorRequestHandler,
  NextFunction,
  Request,
  Response,
} from "express";
import { ZodError } from "zod";
import { AppError, NotFoundError } from "../lib/errors.js";

export function notFoundHandler(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
}

export function createErrorHandler(isProduction: boolean): ErrorRequestHandler {
  return (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: err.details } : {}),
        },
      });
      return;
    }

    if (err instanceof ZodError) {
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed",
          details: err.issues.map((i) => ({
            path: i.path.join(".") || "(root)",
            message: i.message,
          })),
        },
      });
      return;
    }

    // Handle Express JSON syntax errors cleanly
    if (
      err instanceof SyntaxError &&
      "status" in err &&
      (err as { status?: number }).status === 400
    ) {
      res.status(400).json({
        error: {
          code: "INVALID_JSON",
          message: "Malformed JSON request body",
        },
      });
      return;
    }

    if (!isProduction) {
      console.error("[unhandled-error]", err);
    }

    res.status(500).json({
      error: {
        code: "INTERNAL_ERROR",
        message: isProduction
          ? "An unexpected error occurred"
          : err instanceof Error
            ? err.message
            : "Internal server error",
      },
    });
  };
}
