import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { readStoredFile } from "@/lib/storage";

/**
 * Ekran görüntüsünü diskten sunar. Bir kimliğin içeriği hiç değişmediği için tarayıcı ve
 * next/image önbelleği dosyayı süresiz tutabilir (silinen görselin kimliği yeniden kullanılmaz).
 */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/screenshots/[id]">) {
  const { id } = await ctx.params;
  const screenshot = await db.screenshot.findUnique({
    where: { id },
    select: { storagePath: true, mimeType: true },
  });
  if (!screenshot) return new Response("Bulunamadı", { status: 404 });

  let body: Buffer;
  try {
    body = await readStoredFile(screenshot.storagePath);
  } catch {
    return new Response("Dosya bulunamadı", { status: 404 });
  }

  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": screenshot.mimeType,
      "Content-Length": String(body.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      // Tarayıcı içeriği tahmin edip başka bir türde çalıştırmasın
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
