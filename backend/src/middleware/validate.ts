import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { ZodType, ZodTypeDef } from "zod";
import { BadRequestError } from "../lib/errors.js";

function formatZodIssues(issues: { path: (string | number)[]; message: string }[]) {
  return issues.map((issue) => ({
    path: issue.path.join(".") || "(root)",
    message: issue.message,
  }));
}

export function validateBody<T>(
  schema: ZodType<T, ZodTypeDef, unknown>,
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return next(
        new BadRequestError(
          "Request body validation failed",
          "VALIDATION_ERROR",
          formatZodIssues(parsed.error.issues),
        ),
      );
    }
    req.body = parsed.data;
    res.locals.body = parsed.data;
    next();
  };
}

export function validateQuery<T>(
  schema: ZodType<T, ZodTypeDef, unknown>,
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      return next(
        new BadRequestError(
          "Query parameter validation failed",
          "VALIDATION_ERROR",
          formatZodIssues(parsed.error.issues),
        ),
      );
    }
    res.locals.query = parsed.data;
    next();
  };
}

export function validateParams<T>(
  schema: ZodType<T, ZodTypeDef, unknown>,
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.params);
    if (!parsed.success) {
      return next(
        new BadRequestError(
          "Path parameter validation failed",
          "VALIDATION_ERROR",
          formatZodIssues(parsed.error.issues),
        ),
      );
    }
    res.locals.params = parsed.data;
    next();
  };
}
