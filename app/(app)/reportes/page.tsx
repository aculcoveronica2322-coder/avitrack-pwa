"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { T } from "@/lib/tablas";
import { cacheGet, pendingAll, type NecropsiaLocal } from "@/lib/db";
import { JER_VACIA, type Jerarquia, type Reciente } from "@/lib/sync";
import { cargarReporteDB, cargarReporteLocal, generarPDF } from "@/lib/pdf";
import { useSession } from "@/components/Session";
import { useApp } from "@/components/Providers";
import Comparativos from "@/components/Comparativos";

export default function Reportes() {
  const { perfil, rol } = useSession();
  const { online } = useApp();
  const [jer, setJer] = useState<Jerarquia>(JER_VACIA);
  const [filas, setFilas] = useState<Reciente[]>([]);
  const [locales, setLocales] = useState<NecropsiaLocal[]>([]);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"necropsias" | "comparativos">("necropsias");

  useEffect(() => {
    (async () => {
      setJer((await cacheGet<Jerarquia>("jerarquia")) ?? JER_VACIA);
      setLocales(await pendingAll());
      let lista: Reciente[] = (await cacheGet<Reciente[]>("recientes")) ?? [];
      if (navigator.onLine) {
        let qy: any = supabase.from(T.necropsias).select("id,fecha_necropsia,numero_aves,estatus,lote_id,usuario_id").order("fecha_necropsia", { ascending: false }).limit(100);
        if (rol === "veterinario") qy = qy.eq("usuario_id", perfil.id);
        const { data } = await qy;
        if (data) lista = data as Reciente[];
      }
      setFilas(lista);
    })();
  }, [perfil.id, rol]);

  const info = (loteId: string) => {
    const l = jer.lotes.find((x) => x.id === loteId);
    const c = jer.casetas.find((x) => x.id === l?.caseta_id);
    const g = jer.granjas.find((x) => x.id === c?.granja_id);
    return { lote: l?.codigo_lote ?? "—", ubic: `${g?.nombre ?? "—"} · ${c?.nombre ?? "—"}` };
  };

  async function pdf(id: string, fn: () => Promise<any>) {
    setErr(""); setBusy(id);
    try { await generarPDF(await fn()); } catch (e: any) { setErr(e?.message ?? "No se pudo generar el PDF"); }
    setBusy("");
  }

  const visibles = filas.filter((n) => !q || `${info(n.lote_id).lote} ${info(n.lote_id).ubic}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-4xl font-extrabold">Reportes</h2>
        <p className="mt-2 text-zinc-600">Descarga el PDF de cada necropsia o compara granjas, casetas, lotes y periodos.</p>
      </div>
      <div className="flex w-fit rounded-xl bg-zinc-100 p-1">
        {([["necropsias", "PDF por necropsia"], ["comparativos", "Comparativos"]] as const).map(([v, t]) => (
          <button key={v} onClick={() => setTab(v)} className={`rounded-lg px-5 py-2 text-sm font-semibold ${tab === v ? "bg-white shadow" : "text-zinc-500"}`}>{t}</button>
        ))}
      </div>
      {tab === "comparativos" ? <Comparativos /> : (<>
      <input className="w-full max-w-sm rounded-xl border bg-white p-3" placeholder="Buscar por lote, granja o caseta…" value={q} onChange={(e) => setQ(e.target.value)} />
      {err && <p className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{err}</p>}
      {!online && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Sin conexión: solo puedes generar el PDF de necropsias pendientes guardadas en este equipo.</p>}

      {locales.length > 0 && (
        <section className="rounded-2xl border bg-white p-5 shadow-sm">
          <h3 className="font-bold">Pendientes de sincronizar</h3>
          <ul className="mt-3 divide-y">
            {locales.map((n) => (
              <li key={n.id} className="flex items-center justify-between py-3">
                <span><b>Lote {info(n.lote_id).lote}</b> · {new Date(n.fecha_necropsia).toLocaleDateString("es-MX")} · {info(n.lote_id).ubic}</span>
                <Boton busy={busy === n.id} onClick={() => pdf(n.id, () => cargarReporteLocal(n))} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="overflow-x-auto rounded-2xl border bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-zinc-50 text-xs uppercase text-zinc-500"><tr><th className="p-4">Fecha</th><th className="p-4">Lote</th><th className="p-4">Granja · Caseta</th><th className="p-4">Aves</th><th className="p-4">Estatus</th><th className="p-4" /></tr></thead>
          <tbody>
            {visibles.length === 0 && <tr><td colSpan={6} className="p-6 text-zinc-500">Sin necropsias.</td></tr>}
            {visibles.map((n) => (
              <tr key={n.id} className="border-t">
                <td className="p-4">{new Date(n.fecha_necropsia).toLocaleDateString("es-MX")}</td>
                <td className="p-4 font-semibold">{info(n.lote_id).lote}</td>
                <td className="p-4">{info(n.lote_id).ubic}</td>
                <td className="p-4">{n.numero_aves}</td>
                <td className="p-4">{n.estatus}</td>
                <td className="p-4 text-right"><Boton busy={busy === n.id} disabled={!online} onClick={() => pdf(n.id, () => cargarReporteDB(n.id))} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      </>)}
    </div>
  );
}

function Boton({ busy, onClick, disabled }: { busy: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={busy || disabled} className="inline-flex items-center gap-2 rounded-xl bg-[#0b6b57] px-4 py-2 font-semibold text-white disabled:opacity-40">
      {busy ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />} PDF
    </button>
  );
}
