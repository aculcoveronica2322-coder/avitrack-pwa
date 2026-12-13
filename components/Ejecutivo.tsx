"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Bird, Microscope, ShieldAlert, Stethoscope } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { T } from "@/lib/tablas";
import { cacheGet, cacheSet } from "@/lib/db";
import { JER_VACIA, type Jerarquia, type Organo } from "@/lib/sync";
import { useSession } from "./Session";

// Umbrales del semáforo por granja (% de necropsias con al menos un hallazgo severo). Ajustables.
const UMBRAL_ROJO = 30;
const UMBRAL_AMARILLO = 10;
const PERIODOS = [{ d: 30, t: "30 días" }, { d: 90, t: "90 días" }, { d: 365, t: "12 meses" }];
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

type Kpis = {
  necropsias: number; previas: number; aves: number; pctSeveras: number; pctSeverasPrev: number;
  sevProm: number; organoTop: { nombre: string; pct: number } | null;
  granjas: { nombre: string; n: number; pctSev: number; sevProm: number }[];
  tendencia: { mes: string; pct: number; n: number }[];
  actualizado: string;
};

export default function Ejecutivo() {
  const { perfil } = useSession();
  const [dias, setDias] = useState(30);
  const [k, setK] = useState<Kpis | null>(null);
  const [offline, setOffline] = useState(false);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let vivo = true;
    (async () => {
      setCargando(true);
      const clave = `ejecutivo:${perfil.id}:${dias}`;
      try {
        if (!navigator.onLine) throw new Error("offline");
        const jer = (await cacheGet<Jerarquia>("jerarquia")) ?? JER_VACIA;
        const organos = (await cacheGet<Organo[]>("organos")) ?? [];
        const ahora = Date.now(), DIA = 86400000;
        const desde = new Date(ahora - Math.max(dias * 2, 190) * DIA).toISOString();
        const { data: necs, error: e1 } = await supabase.from(T.necropsias)
          .select("id,fecha_necropsia,numero_aves,lote_id").gte("fecha_necropsia", desde).limit(5000);
        if (e1) throw e1;
        const { data: halls, error: e2 } = await supabase.from(T.hallazgos).select("necropsia_id,organo_id,severidad").limit(20000);
        if (e2) throw e2;

        const maxSev = new Map<string, number>();
        const orgPorNec = new Map<string, Set<string>>();
        (halls as any[]).forEach((h) => {
          const s = h.severidad ?? 0;
          maxSev.set(h.necropsia_id, Math.max(maxSev.get(h.necropsia_id) ?? 0, s));
          if (s >= 1 && h.organo_id) orgPorNec.set(h.necropsia_id, (orgPorNec.get(h.necropsia_id) ?? new Set()).add(h.organo_id));
        });
        const sev = (id: string) => maxSev.get(id) ?? 0;
        const t = (n: any) => new Date(n.fecha_necropsia).getTime();
        const act = (necs as any[]).filter((n) => t(n) >= ahora - dias * DIA);
        const prev = (necs as any[]).filter((n) => t(n) < ahora - dias * DIA && t(n) >= ahora - 2 * dias * DIA);
        const pct = (l: any[]) => (l.length ? Math.round((l.filter((n) => sev(n.id) >= 3).length / l.length) * 100) : 0);

        const cuentaOrg = new Map<string, number>();
        act.forEach((n) => orgPorNec.get(n.id)?.forEach((o) => cuentaOrg.set(o, (cuentaOrg.get(o) ?? 0) + 1)));
        const top = [...cuentaOrg.entries()].sort((a, b) => b[1] - a[1])[0];

        const porGranja = new Map<string, any[]>();
        act.forEach((n) => {
          const l = jer.lotes.find((x) => x.id === n.lote_id);
          const c = jer.casetas.find((x) => x.id === l?.caseta_id);
          const g = jer.granjas.find((x) => x.id === c?.granja_id);
          const nom = g?.nombre ?? "Sin granja";
          porGranja.set(nom, [...(porGranja.get(nom) ?? []), n]);
        });
        const granjas = [...porGranja.entries()].map(([nombre, l]) => ({
          nombre, n: l.length, pctSev: pct(l), sevProm: +(l.reduce((s, n) => s + sev(n.id), 0) / l.length).toFixed(1),
        })).sort((a, b) => b.pctSev - a.pctSev || b.sevProm - a.sevProm);

        const tendencia: Kpis["tendencia"] = [];
        const hoy = new Date();
        for (let i = 5; i >= 0; i--) {
          const m = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
          const l = (necs as any[]).filter((n) => { const f = new Date(n.fecha_necropsia); return f.getFullYear() === m.getFullYear() && f.getMonth() === m.getMonth(); });
          tendencia.push({ mes: MESES[m.getMonth()], pct: pct(l), n: l.length });
        }

        const nuevo: Kpis = {
          necropsias: act.length, previas: prev.length, aves: act.reduce((s, n) => s + (n.numero_aves ?? 0), 0),
          pctSeveras: pct(act), pctSeverasPrev: pct(prev),
          sevProm: act.length ? +(act.reduce((s, n) => s + sev(n.id), 0) / act.length).toFixed(2) : 0,
          organoTop: top ? { nombre: organos.find((o) => o.id === top[0])?.nombre ?? "Otro", pct: Math.round((top[1] / act.length) * 100) } : null,
          granjas, tendencia, actualizado: new Date().toISOString(),
        };
        if (!vivo) return;
        setK(nuevo); setOffline(false); await cacheSet(clave, nuevo);
      } catch {
        const c = await cacheGet<Kpis>(clave);
        if (vivo && c) { setK(c); setOffline(true); } else if (vivo) setK(null);
      }
      if (vivo) setCargando(false);
    })();
    return () => { vivo = false; };
  }, [dias, perfil.id]);

  const delta = (a: number, b: number) => (b === 0 ? null : Math.round(((a - b) / b) * 100));
  const dn = k ? delta(k.necropsias, k.previas) : null;
  const dsev = k ? k.pctSeveras - k.pctSeverasPrev : 0;
  const maxT = Math.max(...(k?.tendencia.map((x) => x.pct) ?? [1]), 10);

  return (
    <section className="space-y-4 rounded-3xl border bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-[0.25em] text-emerald-700">INDICADORES EJECUTIVOS</p>
          <h3 className="text-2xl font-extrabold">Panorama sanitario</h3>
        </div>
        <div className="flex rounded-xl bg-zinc-100 p-1">
          {PERIODOS.map((p) => (
            <button key={p.d} onClick={() => setDias(p.d)} className={`rounded-lg px-4 py-2 text-sm font-semibold ${dias === p.d ? "bg-white shadow" : "text-zinc-500"}`}>{p.t}</button>
          ))}
        </div>
      </div>
      {offline && k && <p className="text-sm text-amber-700">Sin conexión: datos guardados el {new Date(k.actualizado).toLocaleString("es-MX")}.</p>}
      {cargando && !k && <p className="text-sm text-zinc-500">Calculando…</p>}
      {!cargando && !k && <p className="text-sm text-zinc-500">Sin datos disponibles (conéctate una vez para calcularlos).</p>}

      {k && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi icon={Microscope} label="Necropsias" valor={k.necropsias.toLocaleString("es-MX")} extra={dn === null ? "Sin periodo previo" : `${dn >= 0 ? "+" : ""}${dn}% vs periodo anterior`} bien={dn === null ? null : dn >= 0} />
            <Kpi icon={Bird} label="Aves evaluadas" valor={k.aves.toLocaleString("es-MX")} extra="En el periodo" bien={null} />
            <Kpi icon={ShieldAlert} label="Necropsias con hallazgo severo" valor={`${k.pctSeveras}%`} extra={`${dsev > 0 ? "+" : ""}${dsev} pts vs periodo anterior`} bien={k.pctSeverasPrev === 0 && k.pctSeveras === 0 ? null : dsev <= 0} />
            <Kpi icon={Stethoscope} label="Órgano más afectado" valor={k.organoTop?.nombre ?? "—"} extra={k.organoTop ? `${k.organoTop.pct}% de las necropsias` : `Severidad media ${k.sevProm}`} bien={null} chico />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border p-5">
              <h4 className="font-bold">Granjas por nivel de alerta</h4>
              <p className="text-xs text-zinc-500">Rojo ≥ {UMBRAL_ROJO}% · amarillo ≥ {UMBRAL_AMARILLO}% de necropsias con hallazgo severo</p>
              <ul className="mt-3 divide-y">
                {k.granjas.length === 0 && <li className="py-3 text-sm text-zinc-500">Sin necropsias en el periodo.</li>}
                {k.granjas.slice(0, 8).map((g) => {
                  const c = g.pctSev >= UMBRAL_ROJO ? "bg-rose-500" : g.pctSev >= UMBRAL_AMARILLO ? "bg-amber-400" : "bg-emerald-500";
                  return (
                    <li key={g.nombre} className="flex items-center gap-3 py-3">
                      <span className={`h-3 w-3 rounded-full ${c}`} />
                      <span className="flex-1 font-semibold">{g.nombre}</span>
                      <span className="text-sm text-zinc-500">{g.n} necr. · sev. media {g.sevProm}</span>
                      <b className="w-12 text-right">{g.pctSev}%</b>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="rounded-2xl border p-5">
              <h4 className="font-bold">Tendencia de casos severos</h4>
              <p className="text-xs text-zinc-500">% de necropsias con hallazgo severo, últimos 6 meses</p>
              <div className="mt-4 flex h-44 items-end gap-3">
                {k.tendencia.map((m) => (
                  <div key={m.mes} className="flex flex-1 flex-col items-center justify-end gap-1">
                    <span className="text-xs text-zinc-500">{m.n ? `${m.pct}%` : "—"}</span>
                    <div className="w-full rounded-lg bg-rose-400" style={{ height: `${Math.max((m.pct / maxT) * 100, m.n ? 3 : 0)}%` }} />
                    <span className="text-xs text-zinc-500">{m.mes}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          {k.granjas.some((g) => g.pctSev >= UMBRAL_ROJO) && (
            <p className="flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700"><AlertTriangle size={16} /> Hay granjas en alerta roja: revisa sus necropsias recientes en Reportes.</p>
          )}
        </>
      )}
    </section>
  );
}

function Kpi({ icon: I, label, valor, extra, bien, chico }: { icon: any; label: string; valor: string; extra: string; bien: boolean | null; chico?: boolean }) {
  return (
    <div className="rounded-2xl border p-5">
      <div className="flex items-start justify-between"><p className="text-sm font-semibold text-zinc-600">{label}</p><I size={20} className="text-emerald-700" /></div>
      <p className={`mt-4 font-extrabold ${chico ? "text-2xl" : "text-4xl"}`}>{valor}</p>
      <p className={`mt-2 flex items-center gap-1 text-xs ${bien === null ? "text-zinc-500" : bien ? "text-emerald-700" : "text-rose-600"}`}>
        {bien === true && <ArrowUpRight size={14} />}{bien === false && <ArrowDownRight size={14} />}{extra}
      </p>
    </div>
  );
}
