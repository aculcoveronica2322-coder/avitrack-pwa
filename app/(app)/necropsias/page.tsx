"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { cacheGet, pendingAll, type NecropsiaLocal } from "@/lib/db";
import { JER_VACIA, refreshCatalogs, type Jerarquia, type Reciente } from "@/lib/sync";
import { useSession } from "@/components/Session";
import { useApp } from "@/components/Providers";

export default function Necropsias() {
  const { puede, perfil, rol } = useSession();
  const { pending } = useApp();
  const [jer, setJer] = useState<Jerarquia>(JER_VACIA);
  const [rec, setRec] = useState<Reciente[]>([]);
  const [loc, setLoc] = useState<NecropsiaLocal[]>([]);

  useEffect(() => {
    (async () => {
      await refreshCatalogs();
      setJer((await cacheGet<Jerarquia>("jerarquia")) ?? JER_VACIA);
      setRec((await cacheGet<Reciente[]>("recientes")) ?? []);
    })();
  }, [pending]);
  useEffect(() => { pendingAll().then(setLoc); }, [pending]);

  const etiquetaLote = (id: string) => {
    const l = jer.lotes.find((x) => x.id === id);
    const c = jer.casetas.find((x) => x.id === l?.caseta_id);
    const g = jer.granjas.find((x) => x.id === c?.granja_id);
    return { codigo: l?.codigo_lote ?? "—", donde: `${g?.nombre ?? "—"} · ${c?.nombre ?? "—"}` };
  };
  const remotas = rol === "veterinario" ? rec.filter((r) => r.usuario_id === perfil.id) : rec;
  const fmt = (v: string) => new Date(v).toLocaleString("es-MX", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-4xl font-extrabold">Necropsias</h2>
          <p className="mt-2 text-zinc-600">Registro sanitario de campo. Funciona sin conexión.</p>
        </div>
        {puede("necropsias") && (
          <Link href="/necropsias/nueva" className="flex items-center gap-2 rounded-2xl bg-[#0b6b57] px-6 py-4 font-semibold text-white"><Plus size={20} /> Nueva necropsia</Link>
        )}
      </div>

      {loc.length > 0 && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5">
          <h3 className="font-bold text-amber-900">Pendientes de sincronizar ({loc.length})</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {loc.map((n) => (
              <li key={n.id} className="rounded-xl bg-white p-3">
                <b>Lote {etiquetaLote(n.lote_id).codigo}</b> · {fmt(n.fecha_necropsia)} · {n.numero_aves} aves · {n.fotos.length} foto(s) · {n.estatus}
                {n.sync_error && <p className="mt-1 text-red-600">Error: {n.sync_error}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-2xl border bg-white p-6 shadow-sm">
        <h3 className="text-xl font-bold">Registradas</h3>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-zinc-50 text-xs tracking-[0.15em] text-zinc-500">
              <tr><th className="px-4 py-3">LOTE</th><th className="px-4 py-3">UBICACIÓN</th><th className="px-4 py-3">FECHA</th><th className="px-4 py-3">AVES</th><th className="px-4 py-3">ESTATUS</th></tr>
            </thead>
            <tbody>
              {remotas.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-zinc-500">Sin registros.</td></tr>}
              {remotas.map((n) => {
                const e = etiquetaLote(n.lote_id);
                return (
                  <tr key={n.id} className="border-t">
                    <td className="px-4 py-4 font-bold">{e.codigo}</td>
                    <td className="px-4 py-4">{e.donde}</td>
                    <td className="px-4 py-4">{fmt(n.fecha_necropsia)}</td>
                    <td className="px-4 py-4">{n.numero_aves ?? "—"}</td>
                    <td className="px-4 py-4">{n.estatus}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
