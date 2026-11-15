"use client";

import { useActionState } from "react";
import { type ActionState, analyzeProject, importCsv, loadSampleData } from "@/app/actions";
import { Button, FormMessage } from "./ui";

const initial: ActionState = { ok: true, message: "" };

export function ImportPanel({
  projectId,
  pending,
  analyzerName,
}: {
  projectId: string;
  pending: number;
  analyzerName: string;
}) {
  const [importState, importAction, importing] = useActionState(importCsv.bind(null, projectId), initial);
  const [sampleState, sampleAction, loadingSample] = useActionState(loadSampleData.bind(null, projectId), initial);
  const [analyzeState, analyzeAction, analyzing] = useActionState(analyzeProject.bind(null, projectId), initial);

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-3">
        <h3 className="text-sm font-medium">1. Geri bildirim ekle</h3>
        <form action={importAction} className="flex flex-wrap items-center gap-2">
          <input
            type="file"
            name="file"
            accept=".csv,text/csv"
            required
            className="max-w-full text-sm file:mr-3 file:rounded-lg file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-sm"
          />
          <Button type="submit" variant="ghost" disabled={importing}>
            {importing ? "Yükleniyor…" : "CSV yükle"}
          </Button>
        </form>
        <p className="text-xs text-muted">
          Başlık satırında <code>text</code> (veya <code>yorum</code>) zorunlu; <code>source</code>, <code>rating</code>
          , <code>date</code> isteğe bağlı.
        </p>
        <FormMessage state={importState} />
        <form action={sampleAction}>
          <Button type="submit" variant="ghost" disabled={loadingSample}>
            {loadingSample ? "Ekleniyor…" : "Örnek veriyi ekle (60 yorum)"}
          </Button>
        </form>
        <FormMessage state={sampleState} />
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-medium">2. Analiz et</h3>
        <p className="text-sm text-muted">
          {pending > 0 ? `${pending} geri bildirim analiz bekliyor.` : "Bekleyen geri bildirim yok."} Analizci:{" "}
          <code>{analyzerName}</code>
        </p>
        <form action={analyzeAction}>
          <Button type="submit" disabled={analyzing || pending === 0}>
            {analyzing ? "Analiz ediliyor…" : "Analizi başlat"}
          </Button>
        </form>
        <FormMessage state={analyzeState} />
      </div>
    </div>
  );
}
