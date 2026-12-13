"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { cacheGet } from "@/lib/db";
import { JER_VACIA, refreshCatalogs, type Jerarquia } from "@/lib/sync";
import { ROL_LABEL } from "@/lib/roles";
import { useSession } from "@/components/Session";
import { useApp } from "@/components/Providers";
import LogoEmpresa from "@/components/LogoEmpresa";
import { prepararLogo } from "@/lib/logos";

export default function Configuracion() {
  const r = useRouter();
  const { perfil, rol } = useSession();
  const { online, pending, failed, syncNow } = useApp();
  const [jer, setJer] = useState<Jerarquia>(JER_VACIA);
  const [msg, setMsg] = useState("");
  useEffect(() => { cacheGet<Jerarquia>("jerarquia").then((j) => j && setJer(j)); }, [msg]);
  const [empSel, setEmpSel] = useState(perfil.compania_id ?? "");
  const [refresco, setRefresco] = useState(0);
  const puedeLogo = rol === "admin" || rol === "superadmin";
  async function subirLogo(file?: File) {
    if (!file || !empSel) return;
    setMsg("");
    try {
      const blob = await prepararLogo(file);
      const path = `${empSel}/logo-${Date.now()}.png`;
      const up = await supabase.storage.from("logos").upload(path, blob, { contentType: "image/png" });
      if (up.error) throw up.error;
      const { error } = await supabase.rpc("fijar_logo", { p_compania: empSel, p_path: path });
      if (error) throw error;
      await refreshCatalogs();
      setRefresco((n) => n + 1);
      setMsg("Logo actualizado.");
    } catch (e) { setMsg(`No se pudo subir el logo: ${(e as { message?: string })?.message ?? e}`); }
  }
  const empresa = jer.companias.find((c) => c.id === perfil.compania_id)?.nombre;

  return (
    <div className="max-w-2xl space-y-6">
      <h2 className="text-4xl font-extrabold">Configuración</h2>
      <section className="space-y-2 rounded-2xl border bg-white p-6 shadow-sm">
        <h3 className="text-xl font-bold">Mi perfil</h3>
        <p><b>Nombre:</b> {perfil.nombre}</p>
        <p><b>Rol:</b> {rol ? ROL_LABEL[rol] : perfil.rol}</p>
        <p><b>Compañía:</b> {perfil.compania_id ? empresa ?? "—" : "Todas (acceso global)"}</p>
      </section>
      {puedeLogo && (
        <section className="space-y-3 rounded-2xl border bg-white p-6 shadow-sm">
          <h3 className="text-xl font-bold">Logo de la empresa</h3>
          <p className="text-sm text-zinc-500">Aparece en el menú y en los PDF de reportes junto al logo de AviTrack. Usa PNG o JPG con fondo transparente o blanco.</p>
          {rol === "superadmin" && (
            <select className="rounded-xl border p-3" value={empSel} onChange={(e) => setEmpSel(e.target.value)}>
              <option value="">Selecciona empresa…</option>
              {jer.companias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          )}
          <div className="flex items-center gap-4">
            <div className="grid h-20 min-w-32 place-items-center rounded-xl border bg-zinc-50 px-3">
              <LogoEmpresa companiaId={empSel} className="h-14" refresco={refresco} />
            </div>
            <label className={`rounded-xl border px-5 py-3 font-semibold ${online && empSel ? "cursor-pointer" : "opacity-40"}`}>
              Subir logo
              <input type="file" accept="image/png,image/jpeg" className="hidden" disabled={!online || !empSel} onChange={(e) => { void subirLogo(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
          </div>
        </section>
      )}
      <section className="space-y-3 rounded-2xl border bg-white p-6 shadow-sm">
        <h3 className="text-xl font-bold">Datos en este dispositivo</h3>
        <p>Conexión: <b>{online ? "En línea" : "Sin conexión"}</b></p>
        <p>Necropsias pendientes de sincronizar: <b>{pending}</b>{failed ? ` (${failed} con error)` : ""}</p>
        <p className="text-sm text-zinc-500">Catálogos guardados: {jer.lotes.length} lotes · {jer.casetas.length} casetas · {jer.granjas.length} granjas.</p>
        <div className="flex flex-wrap gap-3">
          <button disabled={!online} onClick={async () => { await syncNow(); setMsg("Sincronizado."); }} className="rounded-xl bg-[#0b6b57] px-5 py-3 font-semibold text-white disabled:opacity-50">Sincronizar ahora</button>
          <button disabled={!online} onClick={async () => { await refreshCatalogs(); setMsg("Catálogos actualizados."); }} className="rounded-xl border px-5 py-3 font-semibold disabled:opacity-50">Actualizar catálogos</button>
        </div>
        {msg && <p className="text-sm text-emerald-700">{msg}</p>}
      </section>
      <button disabled={!online} onClick={async () => { await supabase.auth.signOut(); r.replace("/login"); }} className="rounded-xl border px-5 py-3 font-semibold text-rose-600 disabled:opacity-50">Cerrar sesión</button>
    </div>
  );
}
