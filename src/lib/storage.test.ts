import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  deleteProjectFiles,
  deleteStoredFile,
  readStoredFile,
  resolveStoragePath,
  saveScreenshotFile,
} from "./storage";

let dir: string;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "radar-storage-"));
  process.env.STORAGE_DIR = dir;
});

afterAll(async () => {
  delete process.env.STORAGE_DIR;
  await rm(dir, { recursive: true, force: true });
});

describe("storage", () => {
  it("dosyayı proje klasörüne sunucunun ürettiği adla yazar ve geri okur", async () => {
    const relative = await saveScreenshotFile("proj1", "png", new Uint8Array([1, 2, 3]));
    expect(relative).toMatch(/^screenshots\/proj1\/[0-9a-f-]{36}\.png$/);
    expect([...(await readStoredFile(relative))]).toEqual([1, 2, 3]);
  });

  it("depolama kökünün dışına çıkan yolları reddeder", () => {
    expect(() => resolveStoragePath("../etc/passwd")).toThrow();
    expect(() => resolveStoragePath("screenshots/../../x")).toThrow();
    expect(() => resolveStoragePath("/etc/passwd")).toThrow();
  });

  it("tek dosyayı ve proje klasörünü siler; olmayan dosyada hata vermez", async () => {
    const relative = await saveScreenshotFile("proj2", "jpg", new Uint8Array([9]));
    await deleteStoredFile(relative);
    await deleteStoredFile(relative);
    await saveScreenshotFile("proj2", "jpg", new Uint8Array([9]));
    await deleteProjectFiles("proj2");
    expect(await readdir(path.join(dir, "screenshots"))).not.toContain("proj2");
  });
});
