import type { NextFunction, Request, Response } from "express";
import type { ZodTypeAny, infer as ZodInfer } from "zod";
import { HttpError } from "../util/http.js";

/**
 * Validate req.body against a Zod schema. Replaces req.body with the parsed
 * (and coerced) value on success.
 */
export function validateBody<S extends ZodTypeAny>(schema: S) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const msg = result.error.issues
        .map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
        .join("; ");
      return next(new HttpError(400, msg));
    }
    req.body = result.data as ZodInfer<S>;
    next();
  };
}
