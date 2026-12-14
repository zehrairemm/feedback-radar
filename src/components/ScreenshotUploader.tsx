"use client";

import { useActionState, useState } from "react";
import { type ActionState, uploadScreenshots } from "@/app/actions";
import { MAX_SCREENSHOT_BYTES, MAX_SCREENSHOTS_PER_UPLOAD } from "@/lib/screenshot-limits";
import { Button, FormMessage } from "./ui";

const initial: ActionState = { ok: true, message: "" };

/** Seçimi sunucuya göndermeden önce denetler; büyük dosyalar boşuna yüklenmesin. */
function checkSelection(files: FileList | null): string | null {
  if (!files || files.length === 0) return null;
  if (files.length > MAX_SCREENSHOTS_PER_UPLOAD) {
    return `Tek seferde en fazla ${MAX_SCREENSHOTS_PER_UPLOAD} görsel seçebilirsiniz.`;
  }
  const tooBig = [...files].filter((f) => f.size > MAX_SCREENSHOT_BYTES).map((f) => f.name);
  return tooBig.length ? `4 MB'tan büyük: ${tooBig.join(", ")}` : null;
}

export function ScreenshotUploader({ projectId }: { projectId: string }) {
  const [state, action, uploading] = useActionState(uploadScreenshots.bind(null, projectId), initial);
  const [selectionError, setSelectionError] = useState<string | null>(null);

  return (
    <div className="space-y-2">
      <form action={action} className="flex flex-wrap items-center gap-2">
        <input
          type="file"
          name="files"
          multiple
          required
          accept="image/png,image/jpeg,image/webp"
          aria-label="Ekran görüntüsü seç"
          onChange={(e) => setSelectionError(checkSelection(e.currentTarget.files))}
          className="max-w-full text-sm file:mr-3 file:rounded-lg file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-sm"
        />
        <Button type="submit" variant="ghost" disabled={uploading || selectionError !== null}>
          {uploading ? "Yükleniyor…" : "Görselleri yükle"}
        </Button>
      </form>
      <p className="text-xs text-muted">
        PNG, JPEG veya WebP · görsel başına en fazla 4 MB · tek seferde {MAX_SCREENSHOTS_PER_UPLOAD} görsel
      </p>
      {selectionError ? <FormMessage state={{ ok: false, message: selectionError }} /> : <FormMessage state={state} />}
    </div>
  );
}
