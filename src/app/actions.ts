"use server";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { runAnalysis } from "@/lib/analysis/pipeline";
import { normalizeEffort, riceScore } from "@/lib/analysis/rice";
import { parseFeedbackCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import { EXTENSIONS, readImageInfo } from "@/lib/image";
import { MAX_SCREENSHOT_BYTES, MAX_SCREENSHOTS_PER_UPLOAD } from "@/lib/screenshot-limits";
import { deleteProjectFiles, deleteStoredFile, saveScreenshotFile } from "@/lib/storage";

export interface ActionState {
  ok: boolean;
  message: string;
}

const ProjectSchema = z.object({
  name: z.string().trim().min(2, "Proje adı en az 2 karakter olmalı.").max(80),
  description: z.string().trim().max(500).default(""),
});

export async function createProject(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = ProjectSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") ?? "",
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const project = await db.project.create({ data: parsed.data });
  revalidatePath("/");
  redirect(`/projects/${project.id}`);
}

export async function deleteProject(projectId: string) {
  await db.project.delete({ where: { id: projectId } });
  await deleteProjectFiles(projectId);
  revalidatePath("/");
  redirect("/");
}

async function insertCsv(projectId: string, content: string): Promise<ActionState> {
  const { rows, skipped, errors } = parseFeedbackCsv(content);
  if (rows.length === 0) {
    return { ok: false, message: errors[0] ?? "CSV'de içe aktarılacak satır bulunamadı." };
  }
  await db.feedback.createMany({ data: rows.map((row) => ({ ...row, projectId })) });
  revalidatePath(`/projects/${projectId}`);
  const notes = [skipped > 0 ? `${skipped} satır atlandı` : null, ...errors].filter(Boolean);
  return {
    ok: true,
    message: `${rows.length} geri bildirim eklendi.${notes.length ? ` (${notes.join("; ")})` : ""}`,
  };
}

export async function importCsv(projectId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Bir CSV dosyası seçin." };
  if (file.size > 4 * 1024 * 1024) return { ok: false, message: "Dosya 4 MB'tan büyük olamaz." };
  return insertCsv(projectId, await file.text());
}

export async function loadSampleData(projectId: string, _prev: ActionState): Promise<ActionState> {
  const content = await readFile(path.join(process.cwd(), "data", "sample-feedback.csv"), "utf8");
  return insertCsv(projectId, content);
}

export async function analyzeProject(projectId: string, _prev: ActionState): Promise<ActionState> {
  try {
    const result = await runAnalysis(projectId);
    revalidatePath(`/projects/${projectId}`);
    return {
      ok: true,
      message: `${result.analyzed} geri bildirim analiz edildi, ${result.themes} tema çıkarıldı.`,
    };
  } catch (error) {
    console.error("analysis failed", error);
    revalidatePath(`/projects/${projectId}`);
    return { ok: false, message: error instanceof Error ? error.message : "Analiz başarısız oldu." };
  }
}

/** PM, modelin tahmin ettiği eforu ekibin gerçek tahminiyle değiştirebilir; skor yeniden hesaplanır. */
export async function updateThemeEffort(themeId: string, formData: FormData) {
  const effort = normalizeEffort(Number(formData.get("effort")));
  const theme = await db.theme.findUniqueOrThrow({ where: { id: themeId } });
  await db.theme.update({
    where: { id: themeId },
    data: { effort, riceScore: riceScore({ ...theme, effort }) },
  });
  revalidatePath(`/projects/${theme.projectId}`);
}

export async function uploadScreenshots(
  projectId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return { ok: false, message: "En az bir görsel seçin." };
  if (files.length > MAX_SCREENSHOTS_PER_UPLOAD) {
    return { ok: false, message: `Tek seferde en fazla ${MAX_SCREENSHOTS_PER_UPLOAD} görsel yüklenebilir.` };
  }
  const project = await db.project.findUnique({ where: { id: projectId }, select: { id: true } });
  if (!project) return { ok: false, message: "Proje bulunamadı." };

  let saved = 0;
  const rejected: string[] = [];
  for (const file of files) {
    if (file.size > MAX_SCREENSHOT_BYTES) {
      rejected.push(`${file.name}: 4 MB'tan büyük`);
      continue;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const info = readImageInfo(bytes);
    if (!info) {
      rejected.push(`${file.name}: PNG, JPEG veya WebP değil`);
      continue;
    }
    const storagePath = await saveScreenshotFile(projectId, EXTENSIONS[info.format], bytes);
    try {
      await db.screenshot.create({
        data: {
          projectId,
          storagePath,
          originalName: file.name.slice(0, 200),
          mimeType: info.mimeType,
          width: info.width,
          height: info.height,
          sizeBytes: bytes.length,
        },
      });
      saved++;
    } catch (error) {
      // Kayıt oluşmadıysa diskte sahipsiz dosya bırakma
      await deleteStoredFile(storagePath);
      throw error;
    }
  }

  revalidatePath(`/projects/${projectId}`);
  const notes = rejected.length ? ` Atlananlar: ${rejected.join("; ")}.` : "";
  return { ok: saved > 0, message: `${saved} ekran görüntüsü eklendi.${notes}` };
}

export async function deleteScreenshot(screenshotId: string) {
  const screenshot = await db.screenshot.delete({ where: { id: screenshotId } });
  await deleteStoredFile(screenshot.storagePath);
  revalidatePath(`/projects/${screenshot.projectId}`);
}
