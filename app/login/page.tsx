"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck, TrendingUp } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { getPerfil, refreshCatalogs } from "@/lib/sync";
import { CONTACTO_EMAIL } from "@/lib/config";

// Imagen del panel derecho: coloca tu foto de pollos en  public/login-bg.jpg
const FONDO = "/login-bg.jpg";

export default function Login() {
  const r = useRouter();
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [ver, setVer] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { getPerfil().then((p) => p && r.replace("/dashboard")); }, [r]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setInfo(""); setBusy(true);
    if (!navigator.onLine) { setErr("Necesitas internet para iniciar sesión la primera vez."); setBusy(false); return; }
    const { error } = await supabase.auth.signInWithPassword({ email, password: pass });
    if (error) { setErr(error.message); setBusy(false); return; }
    const p = await getPerfil();
    if (!p) { setErr("Tu usuario no tiene perfil en la tabla perfiles."); setBusy(false); return; }
    await refreshCatalogs();
    r.replace("/dashboard");
  }

  const entrada = "w-full bg-transparent py-4 outline-none placeholder:text-zinc-400";
  const caja = "flex items-center gap-3 rounded-2xl border bg-white px-4 text-zinc-400 focus-within:border-[#0b6b57] focus-within:text-[#0b6b57]";

  return (
    <div className="min-h-screen bg-[#f3f8f6] p-3 md:p-8">
      <div className="mx-auto grid max-w-[1400px] overflow-hidden rounded-[2rem] bg-white shadow-xl lg:min-h-[calc(100vh-4rem)] lg:grid-cols-2">
        <div className="flex items-center px-8 py-12 md:px-16">
          <form onSubmit={submit} className="mx-auto w-full max-w-md space-y-6">
            <Link href="/" className="flex items-center gap-3">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#059669] text-white"><Activity size={26} /></span>
              <span className="text-2xl font-extrabold">Avi<span className="text-[#059669]">Track</span></span>
            </Link>
            <div className="pt-8">
              <p className="text-xs font-bold tracking-[0.3em] text-[#0b6b57]">PORTAL DE ACCESO</p>
              <h1 className="mt-3 text-5xl font-extrabold leading-tight">Bienvenido a AviTrack</h1>
              <p className="mt-4 text-zinc-500">Inicie sesión para acceder a la plataforma.</p>
            </div>

            <label className="block space-y-2">
              <span className="text-sm font-bold">Correo electrónico</span>
              <span className={caja}><Mail size={20} />
                <input className={entrada} type="email" autoComplete="email" placeholder="nombre@empresa.com" value={email} onChange={(e) => setEmail(e.target.value)} required /></span>
            </label>

            <label className="block space-y-2">
              <span className="flex justify-between text-sm font-bold">
                Contraseña
                <button type="button" className="text-xs text-[#0b6b57]" onClick={() => setInfo("Para restablecer tu contraseña, solicítalo a tu administrador.")}>Recuperar contraseña</button>
              </span>
              <span className={caja}><Lock size={20} />
                <input className={entrada} type={ver ? "text" : "password"} autoComplete="current-password" placeholder="Ingresa tu contraseña" value={pass} onChange={(e) => setPass(e.target.value)} required />
                <button type="button" onClick={() => setVer(!ver)} aria-label="Mostrar contraseña">{ver ? <EyeOff size={20} /> : <Eye size={20} />}</button></span>
            </label>

            {err && <p className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{err}</p>}
            {info && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{info}</p>}

            <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] py-4 font-semibold text-white shadow-lg shadow-emerald-600/30 disabled:opacity-50">
              {busy ? "Entrando…" : <>Iniciar Sesión <ArrowRight size={18} /></>}
            </button>

            <div className="space-y-3 pt-4 text-center text-sm text-zinc-500">
              <p className="flex items-center justify-center gap-2"><ShieldCheck size={16} className="text-[#0b6b57]" /> Acceso seguro a tu información</p>
              <p>¿Necesitas ayuda? <a className="font-bold text-[#0b6b57]" href={`mailto:${CONTACTO_EMAIL}`}>Contactar administrador</a></p>
            </div>
          </form>
        </div>

        <aside
          className="relative hidden flex-col justify-between p-12 text-white lg:flex"
          style={{ backgroundColor: "#073b33", backgroundImage: `linear-gradient(rgba(7,59,51,.72), rgba(7,59,51,.82)), url(${FONDO})`, backgroundSize: "cover", backgroundPosition: "center" }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold tracking-[0.3em]">AVITRACK INSIGHTS</span>
            <span className="flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-1.5 text-xs font-bold"><span className="h-2 w-2 rounded-full bg-emerald-400" /> EN VIVO</span>
          </div>
          <div>
            <p className="font-semibold text-emerald-100">Tecnología para una operación saludable</p>
            <h2 className="mt-4 text-6xl font-extrabold leading-[1.1]">Convierte tus datos en mejores decisiones.</h2>
            <p className="mt-6 max-w-md text-white/80">Monitorea el estado de tus lotes y encuentra señales importantes en un solo lugar.</p>
          </div>
          <div className="grid grid-cols-3 gap-4">
            {[
              { t: "LOTES ACTIVOS", v: "24", s: "+12% este mes", I: TrendingUp },
              { t: "SALUD PROMEDIO", v: "94.8%", s: "", barra: 95 },
              { t: "EVALUACIONES", v: "1,284", s: "Actualizado ahora" },
            ].map((k) => (
              <div key={k.t} className="rounded-2xl border border-white/20 bg-[#073b33]/70 p-5 backdrop-blur">
                <p className="flex justify-between text-[11px] font-bold tracking-widest text-white/70">{k.t}{k.I && <k.I size={14} className="text-emerald-300" />}</p>
                <p className="mt-3 text-3xl font-extrabold">{k.v}</p>
                {k.barra && <div className="mt-3 h-1.5 rounded-full bg-white/20"><div className="h-full rounded-full bg-emerald-400" style={{ width: `${k.barra}%` }} /></div>}
                {k.s && <p className="mt-2 text-xs text-white/70">{k.s}</p>}
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
