"use client";

import { useActionState } from "react";
import { type ActionState, createProject } from "@/app/actions";
import { Button, FormMessage, inputClass } from "./ui";

const initial: ActionState = { ok: true, message: "" };

export function CreateProjectForm() {
  const [state, action, pending] = useActionState(createProject, initial);
  return (
    <form action={action} className="space-y-3">
      <div>
        <label htmlFor="name" className="mb-1 block text-sm font-medium">
          Ürün adı
        </label>
        <input
          id="name"
          name="name"
          required
          minLength={2}
          maxLength={80}
          placeholder="Örn. Odakla"
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="description" className="mb-1 block text-sm font-medium">
          Kısa açıklama <span className="font-normal text-muted">(analize bağlam olarak verilir)</span>
        </label>
        <textarea
          id="description"
          name="description"
          rows={2}
          maxLength={500}
          placeholder="Örn. Üniversite öğrencileri için ders çalışma planlayıcısı ve odak zamanlayıcısı."
          className={inputClass}
        />
      </div>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Oluşturuluyor…" : "Proje oluştur"}
      </Button>
    </form>
  );
}
