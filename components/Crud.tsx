"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { cacheGet, cacheSet } from "@/lib/db";
import { useSession } from "./Session";
import { useApp } from "./Providers";
import type { Modulo } from "@/lib/roles";

export type Row = Record<string, any>;
export type Refs = Record<string, Record<string, Row>>;
export type Field = {
  key: string; label: string;
  type?: "text" | "number" | "date" | "select" | "ref";
  options?: string[]; ref?: string; labelOf?: (r: Row, R: Refs) => string;
  required?: boolean; placeholder?: string; soloSuper?: boolean; def?: () => string;
};
export type Col = { label: string; render: (r: Row, R: Refs) => React.ReactNode };
export type Stat = { label: string; value: string | number; hint?: string };

type Props = {
  modulo: Modulo; singular: string; titulo: string; subtitulo: string; table: string;
  refs?: Record<string, string>; fields: Field[]; columns: Col[];
  stats: (rows: Row[]) => Stat[]; buscar: (r: Row, R: Refs) => string;
  autoCompania?: boolean;
};

export const fmtFecha = (v?: string | null) =>
  v ? new Date(v).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function Crud(p: Props) {
  const { perfil, esSuper, puede } = useSession();
  const { online } = useApp();
  const editable = puede(p.modulo);
  const [rows, setRows] = useState<Row[]>([]);
  const [R, setR] = useState<Refs>({});
  const [loading, setLoading] = useState(true);
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    setLoading(true); setAviso("");
    const clave = `crud:${p.table}`;
    try {
      const nombres = Object.entries(p.refs ?? {});
      const res: any[] = await Promise.all([
        supabase.from(p.table).select("*").order("fecha_alta", { ascending: false }),
        ...nombres.map(([, t]) => supabase.from(t).select("*")),
      ]);
      if (res.some((x) => x.error)) throw new Error(res.find((x) => x.error).error.message);
      const mapas: Refs = {};
      nombres.forEach(([n], i) => {
        mapas[n] = Object.fromEntries((res[i + 1].data as Row[]).map((r) => [r.id, r]));
      });
      setRows(res[0].data); setR(mapas);
      await cacheSet(clave, { rows: res[0].data, R: mapas });
    } catch (e) {
      const c = await cacheGet<{ rows: Row[]; R: Refs }>(clave);
      if (c) { setRows(c.rows); setR(c.R); setAviso("Sin conexión: mostrando los últimos datos guardados."); }
      else setError(e instanceof Error ? e.message : "No se pudo cargar");
    }
    setLoading(false);
  }, [p.table, p.refs]);
  useEffect(() => { cargar(); }, [cargar]);

  const visibles = useMemo(
    () => rows.filter((r) => p.buscar(r, R).toLowerCase().includes(q.toLowerCase())),
    [rows, R, q, p]
  );

  function nuevo() {
    const f: Record<string, string> = {};
    p.fields.forEach((x) => { f[x.key] = x.def ? x.def() : ""; });
    setForm(f); setEditando(null); setError(""); setAbierto(true);
  }
  function editar(r: Row) {
    const f: Record<string, string> = {};
    p.fields.forEach((x) => { f[x.key] = r[x.key] == null ? "" : String(r[x.key]).slice(0, x.type === "date" ? 10 : 999); });
    setForm(f); setEditando(r.id); setError(""); setAbierto(true);
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const payload: Row = {};
    for (const f of p.fields) {
      if (f.soloSuper && !esSuper) continue;
      const v = (form[f.key] ?? "").trim();
      if (f.required && !v) { setError(`Falta: ${f.label}`); return; }
      payload[f.key] = v === "" ? null : f.type === "number" ? Number(v) : v;
    }
    if (p.autoCompania && !esSuper) payload.compania_id = perfil.compania_id;
    setGuardando(true);
    const { error: er } = editando
      ? await supabase.from(p.table).update(payload).eq("id", editando)
      : await supabase.from(p.table).insert(payload);
    setGuardando(false);
    if (er) { setError(er.message); return; }
    setAbierto(false);
    cargar();
  }

  async function borrar(r: Row) {
    if (!confirm(`¿Eliminar este ${p.singular}? Esta acción no se puede deshacer.`)) return;
    const { error: er } = await supabase.from(p.table).delete().eq("id", r.id);
    if (er) setError(er.code === "23503" ? `No se puede eliminar: el ${p.singular} tiene registros relacionados.` : er.message);
    else cargar();
  }

  const campo = "w-full rounded-xl border bg-white p-3";
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-4xl font-extrabold">{p.titulo}</h2>
          <p className="mt-2 text-zinc-600">{p.subtitulo}</p>
        </div>
        {editable && (
          <button onClick={nuevo} disabled={!online}
            className="flex items-center gap-2 rounded-2xl bg-[#0b6b57] px-6 py-4 font-semibold text-white disabled:opacity-50">
            <Plus size={20} /> Nuevo {p.singular}
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {p.stats(rows).map((s) => (
          <div key={s.label} className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-xs font-bold tracking-[0.2em] text-zinc-500">{s.label.toUpperCase()}</p>
            <p className="mt-2 text-4xl font-extrabold">{s.value}</p>
            {s.hint && <p className="mt-1 text-sm text-zinc-500">{s.hint}</p>}
          </div>
        ))}
      </div>

      {abierto && editable && (
        <form onSubmit={guardar} className="space-y-4 rounded-2xl border bg-white p-6 shadow-sm">
          <h3 className="text-2xl font-bold">{editando ? `Editar ${p.singular}` : `Crear ${p.singular}`}</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            {p.fields.filter((f) => !f.soloSuper || esSuper).map((f) => (
              <label key={f.key} className="block text-sm font-medium">
                {f.label}{f.required && " *"}
                {f.type === "ref" ? (
                  <select className={campo} value={form[f.key] ?? ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}>
                    <option value="">Seleccionar…</option>
                    {Object.values(R[f.ref!] ?? {}).map((r) => (
                      <option key={r.id} value={r.id}>{f.labelOf ? f.labelOf(r, R) : r.nombre}</option>
                    ))}
                  </select>
                ) : f.type === "select" ? (
                  <select className={campo} value={form[f.key] ?? ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}>
                    <option value="">Seleccionar…</option>
                    {f.options!.map((o) => <option key={o}>{o}</option>)}
                  </select>
                ) : (
                  <input className={campo} type={f.type ?? "text"} inputMode={f.type === "number" ? "numeric" : undefined}
                    placeholder={f.placeholder} value={form[f.key] ?? ""}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                )}
              </label>
            ))}
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setAbierto(false)} className="rounded-xl border px-5 py-3">Cancelar</button>
            <button disabled={guardando} className="rounded-xl bg-[#0b6b57] px-6 py-3 font-semibold text-white disabled:opacity-50">
              {guardando ? "Guardando…" : `Guardar ${p.singular}`}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-2xl border bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-2xl font-bold">Registrados</h3>
          <div className="flex w-full items-center gap-2 rounded-xl border bg-zinc-50 px-3 sm:w-72">
            <Search size={18} className="text-zinc-400" />
            <input className="w-full bg-transparent p-3 outline-none" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        {aviso && <p className="mt-3 text-sm text-amber-700">{aviso}</p>}
        {!abierto && error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-zinc-50 text-xs tracking-[0.15em] text-zinc-500">
              <tr>
                {p.columns.map((c) => <th key={c.label} className="px-4 py-3">{c.label.toUpperCase()}</th>)}
                {editable && <th className="px-4 py-3 text-right">ACCIONES</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td className="px-4 py-6 text-zinc-500" colSpan={9}>Cargando…</td></tr>
              ) : visibles.length === 0 ? (
                <tr><td className="px-4 py-6 text-zinc-500" colSpan={9}>Sin registros.</td></tr>
              ) : visibles.map((r) => (
                <tr key={r.id} className="border-t">
                  {p.columns.map((c) => <td key={c.label} className="px-4 py-4">{c.render(r, R)}</td>)}
                  {editable && (
                    <td className="px-4 py-4">
                      <div className="flex justify-end gap-2">
                        <button disabled={!online} onClick={() => editar(r)} className="rounded-lg border p-2 disabled:opacity-40"><Pencil size={16} /></button>
                        <button disabled={!online} onClick={() => borrar(r)} className="rounded-lg border p-2 text-rose-600 disabled:opacity-40"><Trash2 size={16} /></button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
