"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function SendReportButton({ inspectionId }: { inspectionId: string }) {
  const [message, setMessage] = useState("");
  return (
    <form
      className="mt-8 flex flex-wrap items-end gap-3 border-t border-border pt-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const response = await fetch("/api/reports/send", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            inspectionId,
            cadence: String(data.get("cadence") ?? "mensal"),
          }),
        });
        const body = await response.json();
        setMessage(body.message ?? body.error ?? "Não foi possível enviar.");
      }}
    >
      <label className="text-sm">
        Periodicidade
        <select name="cadence" className="mt-1 block h-10 rounded-lg border border-input px-3">
          <option value="semanal">Semanal</option>
          <option value="mensal">Mensal</option>
          <option value="personalizado">Personalizado</option>
        </select>
      </label>
      <Button type="submit" className="h-10">Enviar agora para mim</Button>
      {message ? <p className="text-sm">{message}</p> : null}
    </form>
  );
}
