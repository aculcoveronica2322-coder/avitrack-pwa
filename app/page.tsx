"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, ArrowRight, BarChart3, Camera, CheckCircle2, FileText, Microscope, ShieldCheck, Sparkles } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { CONTACTO_EMAIL } from "@/lib/config";

const mailto = `mailto:${CONTACTO_EMAIL}?subject=Solicitud%20de%20demo%20AviTrack`;

export default function Landing() {
  const [dentro, setDentro] = useState(false);
  useEffect(() => { supabase.auth.getSession().then(({ data }) => setDentro(!!data.session)); }, []);
  const entrar = dentro ? "/dashboard" : "/login";
  const textoEntrar = dentro ? "Ir al panel" : "Iniciar sesión";

  const funciones = [
    { i: Microscope, t: "Necropsias digitales", d: "Protocolos guiados para estandarizar cada evaluación en campo, incluso sin internet." },
    { i: Camera, t: "Evidencia fotográfica", d: "Relaciona imágenes con cada hallazgo para un diagnóstico trazable." },
    { i: FileText, t: "Reportes automáticos", d: "Convierte tus datos en informes claros, listos para compartir." },
    { i: BarChart3, t: "Dashboard sanitario", d: "Detecta tendencias con indicadores por empresa, granja y lote." },
  ];

  return (
    <div className="bg-[#f8fbfa]">
      <header className="flex items-center justify-between border-b bg-white px-6 py-4 sm:px-12">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#0b6b57] text-white"><Activity size={24} /></span>
          <span className="text-2xl font-bold">Avi<span className="text-[#0b6b57]">Track</span></span>
        </div>
        <div className="flex items-center gap-3">
          <Link href={entrar} className="font-semibold">{textoEntrar}</Link>
          <a href={mailto} className="hidden rounded-xl bg-zinc-950 px-5 py-3 font-semibold text-white sm:block">Solicitar demo</a>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-16 sm:py-24">
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 px-4 py-2 text-xs font-bold tracking-[0.2em] text-emerald-700">
          <Sparkles size={16} /> SALUD AVÍCOLA INTELIGENTE
        </span>
        <h1 className="mt-6 max-w-3xl text-5xl font-extrabold leading-[1.05] tracking-tight sm:text-7xl">
          Transformando la salud avícola mediante <span className="text-[#0b6b57]">necropsias digitales</span>
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-zinc-600">
          Captura, analiza y monitorea información sanitaria en tiempo real, con o sin conexión a internet.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={entrar} className="flex items-center gap-2 rounded-xl bg-[#0b6b57] px-6 py-4 font-semibold text-white">{textoEntrar} <ArrowRight size={18} /></Link>
          <a href={mailto} className="flex items-center gap-2 rounded-xl border bg-white px-6 py-4 font-semibold">Solicitar demo <ArrowRight size={18} /></a>
        </div>
        <div className="mt-8 flex gap-6 border-t pt-6 text-sm text-zinc-600">
          <span className="flex items-center gap-2"><ShieldCheck size={18} className="text-emerald-700" /> Datos protegidos por empresa</span>
          <span className="flex items-center gap-2"><CheckCircle2 size={18} className="text-emerald-700" /> Pensado para campo</span>
        </div>
      </section>

      <section id="solucion" className="border-t bg-[#f4f8f7] px-6 py-16 sm:px-12">
        <div className="mx-auto max-w-6xl">
          <p className="text-xs font-bold tracking-[0.25em] text-emerald-700">UNA NUEVA FORMA DE TRABAJAR</p>
          <h2 className="mt-3 max-w-3xl text-4xl font-extrabold">Toda la información sanitaria, <span className="text-sky-600">en una sola vista.</span></h2>
          <p className="mt-4 max-w-2xl text-zinc-600">AviTrack conecta el trabajo de campo con las decisiones de gestión para que cada hallazgo se convierta en una acción.</p>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {funciones.map(({ i: I, t, d }) => (
              <div key={t} className="rounded-2xl border bg-white p-6">
                <span className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><I size={24} /></span>
                <h3 className="mt-5 text-lg font-bold">{t}</h3>
                <p className="mt-2 text-sm text-zinc-600">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-6 pb-16 sm:px-12">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 rounded-3xl bg-[#030818] p-10 text-white sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-bold tracking-[0.25em] text-emerald-400">EMPIEZA HOY</p>
            <h2 className="mt-3 max-w-xl text-4xl font-extrabold">Convierte tus datos en decisiones más saludables.</h2>
            <p className="mt-3 text-slate-400">Descubre cómo AviTrack puede adaptarse a la operación de tu empresa.</p>
          </div>
          <a href={mailto} className="flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-4 font-semibold text-[#030818]">Solicitar una demo <ArrowRight size={18} /></a>
        </div>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t bg-white px-6 py-6 text-sm text-zinc-500 sm:px-12">
        <span className="font-semibold text-zinc-800">AviTrack</span>
        <span>avitrack.com.mx · Versión 1.0.0 · © 2026 AviTrack. Todos los derechos reservados.</span>
      </footer>
    </div>
  );
}
