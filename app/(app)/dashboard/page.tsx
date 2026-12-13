"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, ClipboardList, FileText, Leaf, Microscope, Warehouse } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { T } from "@/lib/tablas";
import { cacheGet, cacheSet } from "@/lib/db";
import { JER_VACIA, type Jerarquia, type Organo } from "@/lib/sync";
import { PERMISOS, type Modulo } from "@/lib/roles";
import { useSession } from "@/components/Session";
import Ejecutivo from "@/components/Ejecutivo";

type Datos = {
  conteos: Partial<Record<Modulo, number>>;
  porMes: number[];
  porOrgano: { nombre: string; pct: number }[];
  severidad: { leve: number; moderada: number; severa: number; total: number };
  recientes: { id: string; fecha: string; lote_id: string; estatus: string | null }[];
  actualizado: string;
};
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const COLORES = ["#10b981", "#0ea5e9", "#f59e0b", "#818cf8", "#f43f5e", "#14b8a6"];

async function contar(tabla: string, filtro?: (q: any) => any) {
  let q: any = supabase.from(tabla).select("id", { count: "exact", head: true });
  if (filtro) q = filtro(q);
  const { count, error } = await q;
  if (error) throw error;
  return count ?? 0;
}

export default function Dashboard() {
  const { perfil, rol, esSuper } = useSession();
  const [d, setD] = useState<Datos | null>(null);
  const [jer, setJer] = useState<Jerarquia>(JER_VACIA);
  const [organos, setOrganos] = useState<Organo[]>([]);
  const [offline, setOffline] = useState(false);
  const soloMias = rol === "veterinario";
  const year = new Date().getFullYear();

  useEffect(() => {
    (async () => {
      setJer((await cacheGet<Jerarquia>("jerarquia")) ?? JER_VACIA);
      const orgs = (await cacheGet<Organo[]>("organos")) ?? [];
      setOrganos(orgs);
      const clave = `dashboard:${perfil.id}`;
      try {
        const mias = (q: any) => (soloMias ? q.eq("usuario_id", perfil.id) : q);
        const permisos = PERMISOS[rol!];
        const conteos: Datos["conteos"] = {};
        const tareas: Promise<void>[] = [];
        (["companias", "complejos", "granjas", "lotes", "necropsias"] as Modulo[]).forEach((m) => {
          if (!permisos[m]) return;
          tareas.push(contar(T[m as keyof typeof T] as string, m === "necropsias" ? mias : undefined).then((n) => { conteos[m] = n; }));
        });
        await Promise.all(tareas);

        const { data: necs, error: e1 } = await mias(
          supabase.from(T.necropsias).select("id,fecha_necropsia,lote_id,estatus")
            .gte("fecha_necropsia", `${year}-01-01`).order("fecha_necropsia", { ascending: false })
        );
        if (e1) throw e1;
        const porMes = Array(12).fill(0);
        (necs as any[]).forEach((n) => { porMes[new Date(n.fecha_necropsia).getMonth()]++; });
        const ids = new Set((necs as any[]).map((n) => n.id));

        const { data: halls, error: e2 } = await supabase.from(T.hallazgos).select("necropsia_id,organo_id,severidad").limit(5000);
        if (e2) throw e2;
        const hs = (halls as any[]).filter((h) => ids.has(h.necropsia_id) && (h.severidad ?? 0) >= 1);
        const porOrg = new Map<string, Set<string>>();
        hs.forEach((h) => { if (h.organo_id) porOrg.set(h.organo_id, (porOrg.get(h.organo_id) ?? new Set()).add(h.necropsia_id)); });
        const totalN = Math.max(ids.size, 1);
        const porOrgano = [...porOrg.entries()]
          .map(([id, s]) => ({ nombre: orgs.find((o) => o.id === id)?.nombre ?? "Otro", pct: Math.round((s.size / totalN) * 100) }))
          .sort((a, b) => b.pct - a.pct).slice(0, 6);
        const leve = hs.filter((h) => h.severidad === 1).length;
        const moderada = hs.filter((h) => h.severidad === 2).length;
        const severa = hs.filter((h) => h.severidad >= 3).length;

        const nuevo: Datos = {
          conteos, porMes, porOrgano, severidad: { leve, moderada, severa, total: hs.length },
          recientes: (necs as any[]).slice(0, 5).map((n) => ({ id: n.id, fecha: n.fecha_necropsia, lote_id: n.lote_id, estatus: n.estatus })),
          actualizado: new Date().toISOString(),
        };
        setD(nuevo); await cacheSet(clave, nuevo);
      } catch {
        const c = await cacheGet<Datos>(clave);
        if (c) { setD(c); setOffline(true); }
      }
    })();
  }, [perfil.id, rol, soloMias, year]);

  const hora = new Date().getHours();
  const saludo = hora < 12 ? "Buenos días" : hora < 19 ? "Buenas tardes" : "Buenas noches";
  const hoy = new Date().toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const tarjetas: { m: Modulo; label: string; I: any; color: string }[] = [
    { m: "companias", label: "Total compañías", I: Building2, color: "bg-emerald-50 text-emerald-700" },
    { m: "complejos", label: "Total complejos", I: Warehouse, color: "bg-sky-50 text-sky-700" },
    { m: "granjas", label: "Total granjas", I: Leaf, color: "bg-amber-50 text-amber-600" },
    { m: "lotes", label: "Total lotes", I: ClipboardList, color: "bg-indigo-50 text-indigo-600" },
    { m: "necropsias", label: soloMias ? "Mis necropsias" : "Total necropsias", I: Microscope, color: "bg-rose-50 text-rose-600" },
  ];
  const maxMes = Math.max(...(d?.porMes ?? [1]), 1);
  const mesActual = new Date().getMonth();
  const sev = d?.severidad;
  const tot = Math.max(sev?.total ?? 0, 1);
  const pct = (n: number) => Math.round((n / tot) * 100);
  const radio = 80, circ = 2 * Math.PI * radio;
  const segs = sev ? [[sev.leve, "#10b981"], [sev.moderada, "#fbbf24"], [sev.severa, "#f43f5e"]] as [number, string][] : [];
  let acum = 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="capitalize text-zinc-500">{hoy}</p>
          <h2 className="text-4xl font-extrabold">{saludo}, {perfil.nombre.split(" ")[0]}</h2>
          {soloMias && <p className="mt-1 text-sm text-zinc-500">Estás viendo tu actividad personal.</p>}
          {esSuper && <p className="mt-1 text-sm text-zinc-500">Vista global de todas las compañías.</p>}
        </div>
        {PERMISOS[rol!].reportes && (
          <Link href="/reportes" className="flex items-center gap-2 rounded-2xl bg-[#0b6b57] px-6 py-4 font-semibold text-white"><FileText size={20} /> Generar reporte</Link>
        )}
      </div>
      {offline && <p className="text-sm text-amber-700">Sin conexión: mostrando los últimos datos guardados{d ? ` (${new Date(d.actualizado).toLocaleString("es-MX")})` : ""}.</p>}
      {!d && <p className="text-zinc-500">Cargando…</p>}

      {!soloMias && <Ejecutivo />}

      {d && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {tarjetas.filter((t) => d.conteos[t.m] !== undefined).map(({ m, label, I, color }) => (
              <div key={m} className="rounded-2xl border bg-white p-6 shadow-sm">
                <div className="flex items-start justify-between">
                  <p className="font-semibold text-zinc-600">{label}</p>
                  <span className={`grid h-11 w-11 place-items-center rounded-xl ${color}`}><I size={22} /></span>
                </div>
                <p className="mt-6 text-5xl font-extrabold">{(d.conteos[m] ?? 0).toLocaleString("es-MX")}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border bg-white p-6 shadow-sm">
            <h3 className="text-xl font-bold">Necropsias por mes</h3>
            <p className="text-sm text-zinc-500">Evaluaciones registradas durante {year}</p>
            <div className="mt-6 flex h-56 items-end gap-2">
              {d.porMes.map((n, i) => (
                <div key={i} className="flex flex-1 flex-col items-center justify-end gap-2">
                  <span className="text-xs text-zinc-500">{n || ""}</span>
                  <div className={`w-full rounded-lg ${i === mesActual ? "bg-[#0b6b57]" : "bg-emerald-100"}`} style={{ height: `${Math.max((n / maxMes) * 100, 2)}%` }} />
                  <span className="text-xs text-zinc-500">{MESES[i]}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border bg-white p-6 shadow-sm">
              <h3 className="text-xl font-bold">Hallazgos por órgano</h3>
              <p className="text-sm text-zinc-500">% de necropsias de {year} con hallazgos en el órgano</p>
              <div className="mt-5 space-y-4">
                {d.porOrgano.length === 0 && <p className="text-sm text-zinc-500">Aún no hay hallazgos registrados.</p>}
                {d.porOrgano.map((o, i) => (
                  <div key={o.nombre}>
                    <div className="flex justify-between text-sm font-semibold"><span>{o.nombre}</span><span>{o.pct}%</span></div>
                    <div className="mt-1 h-2 rounded-full bg-zinc-100"><div className="h-2 rounded-full" style={{ width: `${o.pct}%`, background: COLORES[i % COLORES.length] }} /></div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border bg-white p-6 shadow-sm">
              <h3 className="text-xl font-bold">Hallazgos por severidad</h3>
              <p className="text-sm text-zinc-500">Nivel de atención requerido</p>
              <div className="mt-5 flex flex-wrap items-center gap-8">
                <svg width="200" height="200" viewBox="0 0 200 200" className="-rotate-90">
                  <circle cx="100" cy="100" r={radio} fill="none" stroke="#f4f4f5" strokeWidth="26" />
                  {sev && sev.total > 0 && segs.map(([n, c], i) => {
                    const len = (n / tot) * circ; const el = (
                      <circle key={i} cx="100" cy="100" r={radio} fill="none" stroke={c} strokeWidth="26"
                        strokeDasharray={`${len} ${circ - len}`} strokeDashoffset={-acum} />); acum += len; return el;
                  })}
                </svg>
                <div className="space-y-2 text-sm">
                  <p className="text-3xl font-extrabold">{sev?.total ?? 0} <span className="text-base font-medium text-zinc-500">hallazgos</span></p>
                  <p><span className="mr-2 inline-block h-3 w-3 rounded-full bg-emerald-500" />Leve <b className="ml-2">{pct(sev?.leve ?? 0)}%</b></p>
                  <p><span className="mr-2 inline-block h-3 w-3 rounded-full bg-amber-400" />Moderada <b className="ml-2">{pct(sev?.moderada ?? 0)}%</b></p>
                  <p><span className="mr-2 inline-block h-3 w-3 rounded-full bg-rose-500" />Severa <b className="ml-2">{pct(sev?.severa ?? 0)}%</b></p>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div><h3 className="text-xl font-bold">Actividad reciente</h3><p className="text-sm text-zinc-500">Últimas necropsias</p></div>
              <Link href="/necropsias" className="font-semibold text-emerald-700">Ver todo</Link>
            </div>
            <ul className="mt-4 divide-y">
              {d.recientes.length === 0 && <li className="py-3 text-sm text-zinc-500">Sin actividad.</li>}
              {d.recientes.map((n) => {
                const lote = jer.lotes.find((l) => l.id === n.lote_id);
                const cas = jer.casetas.find((c) => c.id === lote?.caseta_id);
                const gr = jer.granjas.find((g) => g.id === cas?.granja_id);
                return (
                  <li key={n.id} className="flex items-center justify-between py-3">
                    <div>
                      <p className="font-semibold">Necropsia · Lote {lote?.codigo_lote ?? "—"}</p>
                      <p className="text-sm text-zinc-500">{gr?.nombre ?? "—"} · {cas?.nombre ?? "—"}</p>
                    </div>
                    <div className="text-right text-sm text-zinc-500">
                      <p>{new Date(n.fecha).toLocaleDateString("es-MX", { day: "2-digit", month: "short" })}</p>
                      <p>{n.estatus}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
