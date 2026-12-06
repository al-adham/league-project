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

/**
 * Proof link for a result/dispute: either an external http(s) URL, or a path to
 * a file this server stored itself (e.g. the scoreboard photo uploaded via
 * /matches/:id/analyze-result, which returns `/uploads/scoreboards/<file>`).
 * The local form is pinned to a server-generated filename shape, so it can't
 * smuggle a scheme or traverse directories.
 */
const LOCAL_UPLOAD_PATH = /^\/uploads\/[a-z]+\/[A-Za-z0-9_-]+\.(jpg|png|webp|gif)$/;

export const proofUrl = (max = 500) =>
  z.union([httpUrl(max), z.string().max(max).regex(LOCAL_UPLOAD_PATH)]);
