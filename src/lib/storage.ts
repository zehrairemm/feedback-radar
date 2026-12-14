import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Yüklenen dosyalar için yerel disk deposu. Yollar her zaman sunucunun ürettiği
 * kimliklerden kurulur; kullanıcının verdiği dosya adı diske hiç yazılmaz.
 */

function storageRoot() {
  return path.resolve(process.env.STORAGE_DIR || path.join(process.cwd(), "storage"));
}

/** Göreli yolu kökün altında mutlak yola çevirir; kökün dışına çıkan (../) yolları reddeder. */
export function resolveStoragePath(relative: string) {
  const root = storageRoot();
  const absolute = path.resolve(root, relative);
  if (!absolute.startsWith(root + path.sep)) throw new Error("Geçersiz depolama yolu.");
  return absolute;
}

function projectDir(projectId: string) {
  return path.posix.join("screenshots", projectId);
}

export async function saveScreenshotFile(projectId: string, extension: string, bytes: Uint8Array) {
  const relative = path.posix.join(projectDir(projectId), `${randomUUID()}.${extension}`);
  const absolute = resolveStoragePath(relative);
  await mkdir(path.dirname(absolute), { recursive: true });
  // "wx": aynı adda dosya varsa üzerine yazma
  await writeFile(absolute, bytes, { flag: "wx" });
  return relative;
}

export function readStoredFile(relative: string) {
  return readFile(resolveStoragePath(relative));
}

export async function deleteStoredFile(relative: string) {
  await unlink(resolveStoragePath(relative)).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
}

export async function deleteProjectFiles(projectId: string) {
  await rm(resolveStoragePath(projectDir(projectId)), { recursive: true, force: true });
}
