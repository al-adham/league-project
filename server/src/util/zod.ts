import { z } from "zod";

/**
 * A URL that must use the http or https scheme.
 *
 * Plain `z.string().url()` accepts dangerous schemes like `javascript:` and
 * `data:` (the WHATWG URL parser considers them valid). Those values later land
 * in `<a href>` / `<img src>` attributes on the client, so a stored
 * `javascript:alert(1)` becomes click-to-execute stored XSS. Restrict to
 * http(s) at the input boundary.
 */
export const httpUrl = (max = 500) =>
  z
    .string()
    .url()
    .max(max)
    .refine((u) => /^https?:\/\//i.test(u.trim()), {
      message: "URL must start with http:// or https://",
    });
