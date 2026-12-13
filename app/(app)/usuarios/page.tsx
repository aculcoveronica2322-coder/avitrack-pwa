"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { T } from "@/lib/tablas";
import { MODULO_LABEL, PERMISOS, ROLES, ROL_LABEL, type Modulo, type Rol } from "@/lib/roles";
import { useSession } from "@/components/Session";
import { useApp } from "@/components/Providers";

const campo = "w-full rounded-xl border bg-white p-3";

export default function Usuarios() {
  const { perfil, esSuper } = useSession();
  const { online } = useApp();
  const [usuarios, setUsuarios] = useState<any[]>([]);
  const [companias, setCompanias] = useState<any[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [f, setF] = useState({ correo: "", nombre: "", password: "", rol: "veterinario", compania_id: "" });
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  const cargar = useCallback(async () => {
    const [u, c] = await Promise.all([
      supabase.from(T.perfiles).select("*").order("nombre"),
      supabase.from(T.companias).select("id,nombre"),
    ]);
    setUsuarios(u.data ?? []); setCompanias(c.data ?? []);
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const rolesPermitidos = (esSuper ? ROLES : ROLES.filter((x) => x !== "superadmin")) as Rol[];

  async function crear(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setOk(""); setBusy(true);
    const { data: s } = await supabase.auth.getSession();
    const res = await fetch("/api/usuarios", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.session?.access_token}` },
      body: JSON.stringify(f),
    });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setErr(j.error ?? "No se pudo crear el usuario"); return; }
    setOk(`Usuario ${f.correo} creado.`); setAbierto(false);
    setF({ correo: "", nombre: "", password: "", rol: "veterinario", compania_id: "" });
    cargar();
  }

  async function cambiarRol(id: string, rol: string) {
    const { error } = await supabase.from(T.perfiles).update({ rol }).eq("id", id);
    if (error) setErr(error.message); else cargar();
  }

  const modulos = Object.keys(MODULO_LABEL) as Modulo[];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-4xl font-extrabold">Usuarios y permisos</h2>
          <p className="mt-2 text-zinc-600">Gestiona el acceso de tu equipo según sus responsabilidades.</p>
        </div>
        <button disabled={!online} onClick={() => { setAbierto(true); setErr(""); setOk(""); }} className="flex items-center gap-2 rounded-2xl bg-[#0b6b57] px-6 py-4 font-semibold text-white disabled:opacity-50"><Plus size={20} /> Nuevo usuario</button>
      </div>
      {ok && <p className="text-sm text-emerald-700">{ok}</p>}

      {abierto && (
        <form onSubmit={crear} className="space-y-4 rounded-2xl border bg-white p-6 shadow-sm">
          <h3 className="text-2xl font-bold">Crear usuario</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">Nombre<input className={campo} required value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></label>
            <label className="text-sm font-medium">Correo<input className={campo} type="email" required value={f.correo} onChange={(e) => setF({ ...f, correo: e.target.value })} /></label>
            <label className="text-sm font-medium">Contraseña inicial (mín. 8)<input className={campo} type="text" required minLength={8} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
            <label className="text-sm font-medium">Rol
              <select className={campo} value={f.rol} onChange={(e) => setF({ ...f, rol: e.target.value })}>
                {rolesPermitidos.map((x) => <option key={x} value={x}>{ROL_LABEL[x]}</option>)}
              </select>
            </label>
            {esSuper && f.rol !== "superadmin" && (
              <label className="text-sm font-medium">Compañía
                <select className={campo} required value={f.compania_id} onChange={(e) => setF({ ...f, compania_id: e.target.value })}>
                  <option value="">Seleccionar…</option>{companias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
              </label>
            )}
          </div>
          {err && <p className="text-sm text-red-600">{err}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setAbierto(false)} className="rounded-xl border px-5 py-3">Cancelar</button>
            <button disabled={busy} className="rounded-xl bg-[#0b6b57] px-6 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Creando…" : "Crear usuario"}</button>
          </div>
        </form>
      )}
      {!abierto && err && <p className="text-sm text-red-600">{err}</p>}

      <div className="overflow-x-auto rounded-2xl border bg-white p-6 shadow-sm">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-zinc-50 text-xs tracking-[0.15em] text-zinc-500">
            <tr><th className="px-4 py-3">NOMBRE</th><th className="px-4 py-3">CORREO</th><th className="px-4 py-3">COMPAÑÍA</th><th className="px-4 py-3">ROL</th></tr>
          </thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.id} className="border-t">
                <td className="px-4 py-3 font-semibold">{u.nombre}</td>
                <td className="px-4 py-3">{u.correo}</td>
                <td className="px-4 py-3">{u.compania_id ? companias.find((c) => c.id === u.compania_id)?.nombre ?? "—" : "Todas"}</td>
                <td className="px-4 py-3">
                  {u.id === perfil.id || (!esSuper && u.rol === "superadmin") ? ROL_LABEL[u.rol as Rol] ?? u.rol : (
                    <select className="rounded-lg border p-2" value={u.rol} disabled={!online} onChange={(e) => cambiarRol(u.id, e.target.value)}>
                      {rolesPermitidos.map((x) => <option key={x} value={x}>{ROL_LABEL[x]}</option>)}
                      {!ROLES.includes(u.rol) && <option value={u.rol}>{u.rol} (no válido)</option>}
                    </select>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto rounded-2xl border bg-white p-6 shadow-sm">
        <h3 className="mb-4 text-xl font-bold">Qué ve cada rol</h3>
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-zinc-50 text-xs tracking-[0.1em] text-zinc-500">
            <tr><th className="px-3 py-3">MÓDULO</th>{ROLES.map((x) => <th key={x} className="px-3 py-3">{ROL_LABEL[x].toUpperCase()}</th>)}</tr>
          </thead>
          <tbody>
            {modulos.map((m) => (
              <tr key={m} className="border-t">
                <td className="px-3 py-3 font-medium">{MODULO_LABEL[m]}</td>
                {ROLES.map((x) => <td key={x} className="px-3 py-3">{PERMISOS[x][m] === "w" ? "✅ Editar" : PERMISOS[x][m] === "r" ? "👁 Ver" : "—"}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
