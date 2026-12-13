/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from "./supabase";
import { T } from "./tablas";
import { cacheGet } from "./db";
import { JER_VACIA, type Jerarquia, type Organo } from "./sync";

export type Dim = "compania" | "complejo" | "granja" | "caseta" | "lote" | "mes";
export const DIMS: { v: Dim; t: string }[] = [
  { v: "compania", t: "Compañía" }, { v: "complejo", t: "Complejo" }, { v: "granja", t: "Granja" },
  { v: "caseta", t: "Caseta" }, { v: "lote", t: "Lote" }, { v: "mes", t: "Periodo (mes)" },
];
export type Fila = { clave: string; nombre: string; n: number; aves: number; pctSev: number; sevProm: number; organoTop: string };
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export async function calcular(dim: Dim, desde: string, hasta: string): Promise<{ filas: Fila[]; total: Fila }> {
  const jer = (await cacheGet<Jerarquia>("jerarquia")) ?? JER_VACIA;
  const organos = (await cacheGet<Organo[]>("organos")) ?? [];
  const { data: necs, error } = await supabase.from(T.necropsias)
    .select("id,fecha_necropsia,numero_aves,lote_id,compania_id")
    .gte("fecha_necropsia", new Date(`${desde}T00:00:00`).toISOString())
    .lte("fecha_necropsia", new Date(`${hasta}T23:59:59`).toISOString())
    .limit(5000);
  if (error) throw error;
  const lista = (necs ?? []) as any[];

  const sev = new Map<string, number>();
  const orgs = new Map<string, Set<string>>();
  const ids = lista.map((n) => n.id);
  const trozos: string[][] = [];
  for (let i = 0; i < ids.length; i += 80) trozos.push(ids.slice(i, i + 80));
  const res = await Promise.all(trozos.map((t) => supabase.from(T.hallazgos).select("necropsia_id,organo_id,severidad").in("necropsia_id", t)));
  for (const r of res) {
    if (r.error) throw r.error;
    (r.data as any[]).forEach((h) => {
      const s = h.severidad ?? 0;
      sev.set(h.necropsia_id, Math.max(sev.get(h.necropsia_id) ?? 0, s));
      if (s >= 1 && h.organo_id) orgs.set(h.necropsia_id, (orgs.get(h.necropsia_id) ?? new Set()).add(h.organo_id));
    });
  }

  const ubic = (loteId: string) => {
    const lote = jer.lotes.find((l) => l.id === loteId);
    const cas = jer.casetas.find((c) => c.id === lote?.caseta_id);
    const gr = jer.granjas.find((g) => g.id === cas?.granja_id);
    const cx = jer.complejos.find((c) => c.id === gr?.complejo_id);
    return { lote, cas, gr, cx, cp: jer.companias.find((c) => c.id === (lote?.compania_id ?? cx?.compania_id)) };
  };
  const clave = (n: any): [string, string] => {
    const u = ubic(n.lote_id);
    switch (dim) {
      case "compania": return [u.cp?.id ?? "-", u.cp?.nombre ?? "Sin compañía"];
      case "complejo": return [u.cx?.id ?? "-", u.cx?.nombre ?? "Sin complejo"];
      case "granja": return [u.gr?.id ?? "-", u.gr?.nombre ?? "Sin granja"];
      case "caseta": return [u.cas?.id ?? "-", u.cas ? `${u.cas.nombre} (${u.gr?.nombre ?? "—"})` : "Sin caseta"];
      case "lote": return [u.lote?.id ?? "-", u.lote ? `Lote ${u.lote.codigo_lote} · ${u.cas?.nombre ?? "—"}` : "Sin lote"];
      default: { const f = new Date(n.fecha_necropsia); return [`${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}`, `${MESES[f.getMonth()]} ${f.getFullYear()}`]; }
    }
  };
  const resumen = (clv: string, nombre: string, l: any[]): Fila => {
    const cuenta = new Map<string, number>();
    l.forEach((n) => orgs.get(n.id)?.forEach((o) => cuenta.set(o, (cuenta.get(o) ?? 0) + 1)));
    const top = [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0];
    return {
      clave: clv, nombre, n: l.length, aves: l.reduce((s, n) => s + (n.numero_aves ?? 0), 0),
      pctSev: l.length ? Math.round((l.filter((n) => (sev.get(n.id) ?? 0) >= 3).length / l.length) * 100) : 0,
      sevProm: l.length ? +(l.reduce((s, n) => s + (sev.get(n.id) ?? 0), 0) / l.length).toFixed(2) : 0,
      organoTop: top ? organos.find((o) => o.id === top[0])?.nombre ?? "Otro" : "—",
    };
  };
  const grupos = new Map<string, { nombre: string; l: any[] }>();
  lista.forEach((n) => { const [k, nom] = clave(n); const g = grupos.get(k) ?? { nombre: nom, l: [] }; g.l.push(n); grupos.set(k, g); });
  const filas = [...grupos.entries()].map(([k, g]) => resumen(k, g.nombre, g.l));
  filas.sort(dim === "mes" ? (a, b) => a.clave.localeCompare(b.clave) : (a, b) => b.pctSev - a.pctSev || b.sevProm - a.sevProm);
  return { filas, total: resumen("total", "Total", lista) };
}
