"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity, BookOpen, Building2, ClipboardList, CloudOff, Cloud, Home, LayoutDashboard, Leaf, LogOut,
  Menu, Microscope, FileText, SlidersHorizontal, Users, Warehouse, X,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { getPerfil, refreshCatalogs, type Perfil } from "@/lib/sync";
import { ADMIN, ESPACIO, MODULO_LABEL, PERMISOS, ROL_LABEL, esRol, type Modulo } from "@/lib/roles";
import { SessionProvider } from "@/components/Session";
import { useApp } from "@/components/Providers";
import LogoEmpresa from "@/components/LogoEmpresa";

const ICONOS: Record<Modulo, React.ComponentType<{ size?: number }>> = {
  dashboard: LayoutDashboard, companias: Building2, complejos: Warehouse, granjas: Leaf,
  casetas: Home, lotes: ClipboardList, necropsias: Microscope, reportes: FileText,
  usuarios: Users, referencias: BookOpen, configuracion: SlidersHorizontal,
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const r = useRouter();
  const path = usePathname();
  const { online, pending, failed, syncNow } = useApp();
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    getPerfil().then((p) => {
      if (!p) r.replace("/login");
      else {
        setPerfil(p);
        refreshCatalogs();
      }
    });
  }, [r]);
  useEffect(() => setMenu(false), [path]);

  if (!perfil) return <p className="mt-20 text-center text-zinc-500">Cargando…</p>;

  const rol = esRol(perfil.rol) ? perfil.rol : null;
  if (!rol) {
    return (
      <div className="mx-auto mt-20 max-w-md rounded-2xl bg-white p-6 text-center shadow">
        <p className="font-medium">Tu perfil tiene un rol no válido: “{perfil.rol}”.</p>
        <p className="mt-2 text-sm text-zinc-500">Pide al administrador que lo cambie a: admin, veterinario, supervisor o direccion.</p>
      </div>
    );
  }
  const permisos = PERMISOS[rol];
  const moduloActual = (path.split("/")[1] || "dashboard") as Modulo;
  const autorizado = permisos[moduloActual] !== undefined;

  const item = (m: Modulo) => {
    if (!permisos[m]) return null;
    const Icono = ICONOS[m];
    const activo = path === `/${m}` || path.startsWith(`/${m}/`);
    return (
      <Link key={m} href={`/${m}`}
        className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-[15px] ${activo ? "bg-white text-[#0b6b57] font-medium" : "text-emerald-50/80 hover:bg-white/10"}`}>
        <Icono size={20} /> <span className="flex-1">{MODULO_LABEL[m]}</span>
        {m === "necropsias" && pending > 0 && (
          <span className="rounded-full bg-rose-100 px-2 text-xs font-semibold text-rose-600">{pending}</span>
        )}
      </Link>
    );
  };

  const sidebar = (
    <div className="flex h-full flex-col bg-[#073b33] text-white">
      <div className="flex items-center gap-3 px-6 py-6">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-200 text-[#073b33]"><Activity size={24} /></span>
        <span className="text-2xl font-bold">AviTrack</span>
      </div>
      {perfil.compania_id && (
        <div className="mx-5 mb-2 grid place-items-center rounded-xl bg-white p-2 empty:hidden">
          <LogoEmpresa companiaId={perfil.compania_id} className="max-h-12" />
        </div>
      )}
      <nav className="flex-1 space-y-1 overflow-y-auto px-4">
        <p className="px-3 pb-2 pt-2 text-xs font-semibold tracking-[0.2em] text-emerald-100/50">ESPACIO DE TRABAJO</p>
        {ESPACIO.map(item)}
        <p className="px-3 pb-2 pt-6 text-xs font-semibold tracking-[0.2em] text-emerald-100/50">ADMINISTRACIÓN</p>
        {ADMIN.map(item)}
      </nav>
      <div className="flex items-center gap-3 border-t border-white/10 px-5 py-4">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-emerald-200 font-semibold text-[#073b33]">
          {perfil.nombre.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{perfil.nombre}</p>
          <p className="text-sm text-emerald-100/60">{ROL_LABEL[rol]}</p>
        </div>
        <button title="Cerrar sesión" disabled={!online}
          onClick={async () => { await supabase.auth.signOut(); r.replace("/login"); }}
          className="rounded-lg p-2 text-emerald-100/70 hover:bg-white/10 disabled:opacity-40"><LogOut size={18} /></button>
      </div>
    </div>
  );

  return (
    <SessionProvider value={perfil}>
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-72 shrink-0 lg:block">{sidebar}</aside>
        {menu && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-black/40" onClick={() => setMenu(false)} />
            <div className="absolute inset-y-0 left-0 w-72">{sidebar}</div>
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className={`flex items-center justify-between gap-3 px-4 py-2 text-sm text-white ${online ? "bg-emerald-700" : "bg-amber-600"}`}>
            <span className="flex items-center gap-2">
              {online ? <Cloud size={16} /> : <CloudOff size={16} />}
              {online ? "En línea" : "Sin conexión — se guarda en el dispositivo"}
            </span>
            <span className="flex items-center gap-3">
              {pending > 0 && <span>{pending} pendiente(s){failed ? ` · ${failed} con error` : ""}</span>}
              {online && pending > 0 && (
                <button onClick={syncNow} className="rounded bg-white/20 px-2 py-0.5">Sincronizar</button>
              )}
            </span>
          </div>
          <header className="flex items-center justify-between border-b bg-white px-4 py-4 sm:px-8">
            <div className="flex items-center gap-3">
              <button className="rounded-lg p-2 lg:hidden" onClick={() => setMenu(true)}><Menu /></button>
              <div>
                <p className="text-xs font-semibold tracking-[0.2em] text-emerald-700">PANEL SANITARIO</p>
                <h1 className="text-xl font-bold">{MODULO_LABEL[moduloActual] ?? ""}</h1>
              </div>
            </div>
            <div className="text-right text-sm">
              <p className="font-semibold">{ROL_LABEL[rol]}</p>
              <p className="text-zinc-500">{perfil.nombre}</p>
            </div>
          </header>
          <main className="p-4 sm:p-8">
            {autorizado ? children : (
              <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
                <X className="mx-auto mb-2 text-rose-500" />
                <p className="font-medium">Tu rol ({ROL_LABEL[rol]}) no tiene acceso a esta sección.</p>
                <Link href="/dashboard" className="mt-3 inline-block text-emerald-700 underline">Ir al dashboard</Link>
              </div>
            )}
          </main>
        </div>
      </div>
    </SessionProvider>
  );
}
