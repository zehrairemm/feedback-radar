import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CreateProjectForm } from "@/components/CreateProjectForm";
import { Card, CardTitle } from "@/components/ui";
import { getProjects } from "@/lib/queries";

async function ProjectList() {
  await connection();
  const projects = await getProjects();
  if (projects.length === 0) {
    return <p className="text-sm text-muted">Henüz proje yok. Soldan bir tane oluşturun.</p>;
  }
  return (
    <ul className="divide-y divide-border">
      {projects.map((p) => (
        <li key={p.id}>
          <Link href={`/projects/${p.id}`} className="flex items-center justify-between gap-4 py-3 hover:text-accent">
            <span className="min-w-0">
              <span className="block truncate font-medium">{p.name}</span>
              {p.description && <span className="block truncate text-sm text-muted">{p.description}</span>}
            </span>
            <span className="shrink-0 text-sm text-muted">
              {p._count.feedback} geri bildirim · {p._count.themes} tema
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const STEPS = [
  ["Topla", "Uygulama mağazası yorumlarını, destek taleplerini veya anket cevaplarını CSV olarak yükle."],
  ["Anla", "Claude her yorumun duygusunu, kategorisini ve konusunu çıkarır; benzer konuları temalarda birleştirir."],
  ["Önceliklendir", "Her tema RICE skoruyla sıralanır. Eforu ekibinin tahminiyle düzelt, skor anında güncellenir."],
];

export default function Home() {
  return (
    <div className="space-y-8">
      <section className="max-w-2xl space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">Yüzlerce yorumu, sıralı bir yol haritasına çevir.</h1>
        <p className="text-muted">
          Feedback Radar, kullanıcı geri bildirimlerini LLM ile temalara ayırır ve hangi sorunun önce çözülmesi
          gerektiğini RICE çerçevesiyle gösterir.
        </p>
      </section>

      <ol className="grid gap-4 sm:grid-cols-3">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="rounded-xl border border-border bg-surface p-4">
            <span className="text-xs font-medium text-accent">{i + 1}</span>
            <p className="font-medium">{title}</p>
            <p className="mt-1 text-sm text-muted">{text}</p>
          </li>
        ))}
      </ol>

      <div className="grid gap-6 md:grid-cols-[2fr_3fr]">
        <Card>
          <CardTitle>Yeni proje</CardTitle>
          <CreateProjectForm />
        </Card>
        <Card>
          <CardTitle>Projeler</CardTitle>
          <Suspense fallback={<p className="text-sm text-muted">Yükleniyor…</p>}>
            <ProjectList />
          </Suspense>
        </Card>
      </div>
    </div>
  );
}
