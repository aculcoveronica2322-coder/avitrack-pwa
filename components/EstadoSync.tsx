"use client";
import { Cloud, CloudOff, Upload } from "lucide-react";
import { useApp } from "./Providers";

export default function EstadoSync() {
  const { online, pending, failed, syncNow } = useApp();
  const filas = [
    { t: "Disponible offline", I: CloudOff, on: !online },
    { t: "Pendiente de sincronizar", I: Upload, on: pending > 0 },
    { t: "Sincronizado", I: Cloud, on: online && pending === 0 },
  ];
  return (
    <div className="rounded-2xl border bg-white p-5 shadow-sm">
      <p className="text-xs font-bold tracking-[0.2em] text-zinc-500">ESTADO DE SINCRONIZACIÓN</p>
      <ul className="mt-4 space-y-3">
        {filas.map(({ t, I, on }) => (
          <li key={t} className={`flex items-center gap-3 ${on ? "font-semibold" : "text-zinc-400"}`}>
            <span className={`grid h-10 w-10 place-items-center rounded-xl ${on ? (t.startsWith("Pendiente") ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700") : "bg-zinc-100"}`}><I size={18} /></span>
            <span className="flex-1 text-sm">{t}{t.startsWith("Pendiente") && pending > 0 ? ` (${pending})` : ""}</span>
            {on && <span className={`h-2.5 w-2.5 rounded-full ${t.startsWith("Pendiente") ? "bg-amber-500" : "bg-emerald-500"}`} />}
          </li>
        ))}
      </ul>
      {failed > 0 && <p className="mt-3 text-xs text-red-600">{failed} con error: se reintenta solo.</p>}
      {online && pending > 0 && (
        <button onClick={syncNow} className="mt-3 w-full rounded-xl border px-3 py-2 text-sm font-semibold text-emerald-700">Sincronizar ahora</button>
      )}
    </div>
  );
}
