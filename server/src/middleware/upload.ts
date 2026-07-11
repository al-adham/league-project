import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import multer from "multer";
import { badRequest } from "../util/http.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// server/uploads, outside src so it survives independent of the build output.
export const UPLOADS_ROOT = path.resolve(__dirname, "../../uploads");

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

/**
 * Multer instance scoped to a subdirectory (e.g. "avatars", "headers").
 * Filenames are server-generated (userId + random UUID) — never derived from
 * the client-supplied filename — to rule out path traversal or collisions.
 * Only a fixed set of raster image types is accepted; SVG is deliberately
 * excluded since it can carry embedded scripts.
 */
export function imageUpload(subdir: string) {
  const dir = path.join(UPLOADS_ROOT, subdir);
  fs.mkdirSync(dir, { recursive: true });

  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, dir),
      filename: (req, file, cb) => {
        const ext = EXT_BY_MIME[file.mimetype];
        const userId = (req as { user?: { sub: number } }).user?.sub ?? "anon";
        cb(null, `${userId}-${crypto.randomUUID()}${ext}`);
      },
    }),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (!EXT_BY_MIME[file.mimetype]) {
        cb(badRequest("Only JPEG, PNG, WEBP, or GIF images are allowed"));
        return;
      }
      cb(null, true);
    },
  });
}

/** Delete a previously-uploaded file given its public /uploads/... URL path, if it exists. */
export function deleteUploadedFile(publicPath: string | null): void {
  if (!publicPath || !publicPath.startsWith("/uploads/")) return;
  const abs = path.join(UPLOADS_ROOT, publicPath.slice("/uploads/".length));
  if (path.dirname(abs).startsWith(UPLOADS_ROOT)) {
    fs.unlink(abs, () => {});
  }
}
