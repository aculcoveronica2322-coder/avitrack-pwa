"use client";
import { useEffect, useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { calcular, DIMS, type Dim, type Fila } from "@/lib/comparativo";
import { generarPDFComparativo } from "@/lib/pdf";
import { useSession } from "./Session";
import { useApp } from "./Providers";

const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const hace = (dias: number) => iso(new Date(Date.now() - dias * 86400000));

export default function Comparativos() {
  const { perfil, esSuper } = useSession();
  const { online } = useApp();
  const [dim, setDim] = useState<Dim>("granja");
  const [desde, setDesde] = useState(hace(90));
  const [hasta, setHasta] = useState(iso(new Date()));
  const [res, setRes] = useState<{ filas: Fila[]; total: Fila } | null>(null);
  const [cargando, setCargando] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!online) return;
    let vivo = true;
    setCargando(true); setErr("");
    calcular(dim, desde, hasta)
      .then((r) => vivo && setRes(r))
      .catch((e) => vivo && setErr(e?.message ?? "No se pudo calcular"))
      .finally(() => vivo && setCargando(false));
    return () => { vivo = false; };
  }, [dim, desde, hasta, online]);

  const dimTexto = DIMS.find((x) => x.v === dim)!.t;
  const color = (p: number) => (p >= 30 ? "bg-rose-500" : p >= 10 ? "bg-amber-400" : "bg-emerald-500");
  const maxPct = Math.max(...(res?.filas.map((f) => f.pctSev) ?? [1]), 10);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-4 rounded-2xl border bg-white p-5 shadow-sm">
        <label className="space-y-1 text-sm font-semibold">Comparar por
          <select className="mt-1 block rounded-xl border p-3 font-normal" value={dim} onChange={(e) => setDim(e.target.value as Dim)}>
            {DIMS.filter((x) => esSuper || x.v !== "compania").map((x) => <option key={x.v} value={x.v}>{x.t}</option>)}
          </select></label>
        <label className="space-y-1 text-sm font-semibold">Desde
          <input type="date" className="mt-1 block rounded-xl border p-3 font-normal" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} /></label>
        <label className="space-y-1 text-sm font-semibold">Hasta
          <input type="date" className="mt-1 block rounded-xl border p-3 font-normal" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} /></label>
        <div className="flex gap-2">
          {[["30 días", 30], ["90 días", 90], ["12 meses", 365]].map(([t, d]) => (
            <button key={t} type="button" onClick={() => { setDesde(hace(d as number)); setHasta(iso(new Date())); }} className="rounded-xl border px-3 py-3 text-sm font-semibold">{t}</button>
          ))}
        </div>
        <button disabled={!res || !res.filas.length}
          onClick={() => res && generarPDFComparativo({ dim, dimTexto, desde, hasta, ...res, companiaId: perfil.compania_id })}
          className="ml-auto inline-flex items-center gap-2 rounded-xl bg-[#0b6b57] px-5 py-3 font-semibold text-white disabled:opacity-40"><FileDown size={18} /> PDF</button>
      </div>

      {!online && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Los comparativos necesitan conexión para calcularse.</p>}
      {err && <p className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{err}</p>}
      {cargando && <p className="flex items-center gap-2 text-sm text-zinc-500"><Loader2 size={16} className="animate-spin" /> Calculando…</p>}

      {res && (
        <div className="overflow-x-auto rounded-2xl border bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-50 text-xs uppercase text-zinc-500">
              <tr><th className="p-4">{dimTexto}</th><th className="p-4">Necropsias</th><th className="p-4">Aves</th><th className="p-4">% con hallazgo severo</th><th className="p-4">Sev. media (0–3)</th><th className="p-4">Órgano más afectado</th></tr>
            </thead>
            <tbody>
              {res.filas.length === 0 && <tr><td colSpan={6} className="p-6 text-zinc-500">Sin necropsias en el periodo.</td></tr>}
              {res.filas.map((f) => (
                <tr key={f.clave} className="border-t">
                  <td className="p-4 font-semibold">{f.nombre}</td>
                  <td className="p-4">{f.n}</td>
                  <td className="p-4">{f.aves.toLocaleString("es-MX")}</td>
                  <td className="w-64 p-4">
                    <div className="flex items-center gap-3">
                      <div className="h-2 flex-1 rounded-full bg-zinc-100"><div className={`h-2 rounded-full ${color(f.pctSev)}`} style={{ width: `${(f.pctSev / maxPct) * 100}%` }} /></div>
                      <b className="w-10 text-right">{f.pctSev}%</b>
                    </div>
                  </td>
                  <td className="p-4">{f.sevProm}</td>
                  <td className="p-4">{f.organoTop}</td>
                </tr>
              ))}
            </tbody>
            {res.filas.length > 0 && (
              <tfoot><tr className="border-t bg-zinc-50 font-bold"><td className="p-4">Total</td><td className="p-4">{res.total.n}</td><td className="p-4">{res.total.aves.toLocaleString("es-MX")}</td><td className="p-4">{res.total.pctSev}%</td><td className="p-4">{res.total.sevProm}</td><td className="p-4">{res.total.organoTop}</td></tr></tfoot>
            )}
          </table>
        </div>
      )}
    </div>
  );
}
