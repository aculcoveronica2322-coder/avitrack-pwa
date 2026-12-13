"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Camera, Check, ImagePlus, Lock, Trash2 } from "lucide-react";
import { cacheDel, cacheGet, cacheSet, pendingPut, type DiagLocal, type FotoLocal, type HallazgoLocal } from "@/lib/db";
import { JER_VACIA, compressImage, syncPending, type CatHallazgo, type Jerarquia, type Organo } from "@/lib/sync";
import { useSession } from "@/components/Session";
import { useApp } from "@/components/Providers";
import EstadoSync from "@/components/EstadoSync";
import Referencias, { SEV } from "@/components/Referencias";

type DatosOrgano = { sev: number | null; hallazgos: string[]; comentario: string; fotos: FotoLocal[]; pre: string; fin: string; rec: string };
const vacio = (): DatosOrgano => ({ sev: null, hallazgos: [], comentario: "", fotos: [], pre: "", fin: "", rec: "" });
type General = { compania: string; complejo: string; granja: string; caseta: string; lote: string; vet: string; fecha: string; aves: string; peso: string; obs: string };
type Borrador = { d: General; orgSel: string[]; idx: number; paso: number; datos: Record<string, DatosOrgano>; dxGeneral: string };

const uid = () => crypto.randomUUID();
const PASOS = ["Datos generales", "Órganos", "Hallazgos", "Fotografías", "Diagnóstico", "Resumen"];
const campo = "w-full rounded-xl border bg-white p-3 disabled:bg-zinc-100 disabled:text-zinc-600";
const ahoraLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

function Miniaturas({ fotos, quitar }: { fotos: FotoLocal[]; quitar: (id: string) => void }) {
  const urls = useMemo(() => fotos.map((f) => ({ id: f.id, url: URL.createObjectURL(f.blob) })), [fotos]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u.url)), [urls]);
  return (
    <div className="mt-3 flex flex-wrap gap-3">
      {urls.map((u) => (
        <div key={u.id} className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={u.url} alt="" className="h-28 w-28 rounded-xl object-cover" />
          <button type="button" onClick={() => quitar(u.id)} className="absolute -right-2 -top-2 rounded-full bg-rose-600 p-1.5 text-white"><Trash2 size={12} /></button>
        </div>
      ))}
    </div>
  );
}

export default function NuevaNecropsia() {
  const r = useRouter();
  const { perfil, rol, esSuper } = useSession();
  const { online, recount } = useApp();
  const [jer, setJer] = useState<Jerarquia>(JER_VACIA);
  const [organos, setOrganos] = useState<Organo[]>([]);
  const [cat, setCat] = useState<CatHallazgo[]>([]);
  const [paso, setPaso] = useState(0);
  const [idx, setIdx] = useState(0); // órgano actual dentro de orgSel
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [listo, setListo] = useState(false);
  const [guardado, setGuardado] = useState<null | "subida" | "provisional">(null);
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);

  const [d, setD] = useState<General>({
    compania: perfil.compania_id ?? "", complejo: "", granja: "", caseta: "", lote: "",
    vet: rol === "veterinario" ? perfil.id : "", fecha: ahoraLocal(), aves: "", peso: "", obs: "",
  });
  const [orgSel, setOrgSel] = useState<string[]>([]);
  const [datos, setDatos] = useState<Record<string, DatosOrgano>>({});
  const [dxGeneral, setDxGeneral] = useState("");

  // Carga de catálogos (caché local) y recuperación de borrador si la pestaña se cerró a mitad de necropsia
  useEffect(() => {
    (async () => {
      setJer((await cacheGet<Jerarquia>("jerarquia")) ?? JER_VACIA);
      const o = ((await cacheGet<Organo[]>("organos")) ?? []).slice().sort((a, b) => (a.orden ?? 999) - (b.orden ?? 999) || a.nombre.localeCompare(b.nombre));
      setOrganos(o);
      setCat((await cacheGet<CatHallazgo[]>("catalogo")) ?? []);
      const b = await cacheGet<Borrador>(`borrador:${perfil.id}`);
      if (b && b.d.lote && window.confirm("Hay una necropsia sin terminar en este equipo. ¿Quieres continuarla?")) {
        setD(b.d); setOrgSel(b.orgSel); setIdx(b.idx); setPaso(b.paso); setDatos(b.datos); setDxGeneral(b.dxGeneral);
      } else if (b) await cacheDel(`borrador:${perfil.id}`);
      setListo(true);
    })();
  }, [perfil.id]);

  // Autoguardado del borrador (sobrevive a recargas y a cortes de internet)
  useEffect(() => {
    if (!listo || guardado) return;
    const t = setTimeout(() => { void cacheSet(`borrador:${perfil.id}`, { d, orgSel, idx, paso, datos, dxGeneral } satisfies Borrador); }, 600);
    return () => clearTimeout(t);
  }, [listo, guardado, d, orgSel, idx, paso, datos, dxGeneral, perfil.id]);

  const companias = jer.companias;
  const complejos = jer.complejos.filter((x) => !d.compania || x.compania_id === d.compania);
  const granjas = jer.granjas.filter((x) => x.complejo_id === d.complejo);
  const casetas = jer.casetas.filter((x) => x.granja_id === d.granja);
  const lotes = jer.lotes.filter((x) => x.caseta_id === d.caseta);
  const vets = jer.vets.filter((v) => v.id === perfil.id || ((!d.compania || v.compania_id === d.compania) && v.rol === "veterinario"));

  // Datos bloqueados según el rol de quien ingresa
  const bloqCompania = !esSuper && !!perfil.compania_id;
  const bloqVet = rol === "veterinario";
  const unico = (lista: unknown[]) => lista.length === 1;
  useEffect(() => {
    // Si solo hay una opción disponible, se fija sola y queda bloqueada
    setD((p) => {
      let n = { ...p };
      if (!n.compania && companias.length === 1) n.compania = companias[0].id;
      const cx = jer.complejos.filter((x) => !n.compania || x.compania_id === n.compania);
      if (!n.complejo && cx.length === 1) n.complejo = cx[0].id;
      const gx = jer.granjas.filter((x) => x.complejo_id === n.complejo);
      if (!n.granja && gx.length === 1) n.granja = gx[0].id;
      const sx = jer.casetas.filter((x) => x.granja_id === n.granja);
      if (!n.caseta && sx.length === 1) n.caseta = sx[0].id;
      return JSON.stringify(n) === JSON.stringify(p) ? p : n;
    });
  }, [jer, companias, d.compania, d.complejo, d.granja]);

  const set = (k: keyof General, v: string, limpiar: (keyof General)[] = []) =>
    setD((p) => ({ ...p, [k]: v, ...Object.fromEntries(limpiar.map((c) => [c, ""])) }));
  const org = (id: string) => organos.find((o) => o.id === id);
  const actualId = orgSel[idx];
  const actual = actualId ? org(actualId) : undefined;
  const da = (actualId && datos[actualId]) || vacio();
  const upd = (patch: Partial<DatosOrgano>) => setDatos((p) => ({ ...p, [actualId]: { ...(p[actualId] ?? vacio()), ...patch } }));

  function irPaso(p: number) { setErr(""); setPaso(p); window.scrollTo({ top: 0 }); }

  function siguiente() {
    setErr("");
    if (paso === 0) {
      if (!d.lote) return setErr("Selecciona compañía, complejo, granja, caseta y lote.");
      if (!d.aves || Number(d.aves) <= 0) return setErr("Captura el número de aves evaluadas.");
      if (!d.vet) return setErr("Selecciona al veterinario responsable.");
    }
    if (paso === 1) {
      if (!orgSel.length) return setErr("Elige al menos un órgano para evaluar.");
      setIdx(0);
    }
    if (paso === 2 && da.sev === null) return setErr("Marca la severidad observada (0 = Normal).");
    if (paso === 2 && da.sev! > 0 && !da.hallazgos.length && !da.comentario.trim()) return setErr("Elige el hallazgo o escribe un comentario.");
    irPaso(paso + 1);
  }

  async function agregarFotos(files: FileList | null) {
    if (!files || !actualId) return;
    const nuevas: FotoLocal[] = [];
    for (const f of Array.from(files)) nuevas.push({ id: uid(), hallazgo_id: null, organo_id: actualId, blob: await compressImage(f), descripcion: actual?.nombre ?? "" });
    setDatos((p) => ({ ...p, [actualId]: { ...(p[actualId] ?? vacio()), fotos: [...(p[actualId]?.fotos ?? []), ...nuevas] } }));
  }

  function continuarConOtro() {
    // Siguiente órgano de la cola: se repite Hallazgos → Fotografías → Diagnóstico
    setIdx((i) => i + 1); irPaso(2);
  }
  function terminarEvaluacion() {
    // Los órganos que no se alcanzaron a evaluar se quitan del registro
    setOrgSel((s) => s.slice(0, idx + 1)); irPaso(5);
  }

  async function guardar() {
    const lote = jer.lotes.find((l) => l.id === d.lote);
    if (!lote) return setErr("Selecciona un lote.");
    setBusy(true);
    const hallazgos: HallazgoLocal[] = [];
    const diagnosticos: DiagLocal[] = [];
    const fotos: FotoLocal[] = [];
    for (const oid of orgSel) {
      const x = datos[oid] ?? vacio();
      if (x.sev === null) continue;
      if (x.sev === 0 || !x.hallazgos.length) {
        hallazgos.push({ id: uid(), organo_id: oid, catalogo_hallazgo_id: null, severidad: x.sev, comentario: x.comentario });
      } else {
        x.hallazgos.forEach((cid, i) => hallazgos.push({ id: uid(), organo_id: oid, catalogo_hallazgo_id: cid, severidad: x.sev!, comentario: i === 0 ? x.comentario : "" }));
      }
      if (x.pre || x.fin || x.rec) diagnosticos.push({ id: uid(), organo_id: oid, diagnostico_preliminar: x.pre, diagnostico_final: x.fin, recomendaciones: x.rec });
      fotos.push(...x.fotos);
    }
    if (dxGeneral.trim()) diagnosticos.push({ id: uid(), organo_id: null, diagnostico_preliminar: "", diagnostico_final: dxGeneral.trim(), recomendaciones: "" });
    const conexion = navigator.onLine;
    // 1) Siempre se guarda primero en el equipo: nada se pierde aunque no haya internet
    await pendingPut({
      id: uid(),
      compania_id: lote.compania_id ?? (d.compania || perfil.compania_id),
      lote_id: d.lote,
      usuario_id: d.vet || perfil.id,
      fecha_necropsia: new Date(d.fecha).toISOString(),
      numero_aves: Number(d.aves),
      peso_promedio: d.peso ? Number(d.peso) : null,
      observaciones_generales: d.obs.trim(),
      estatus: "completada",
      hallazgos, diagnosticos, fotos,
      created_at: Date.now(),
    });
    await cacheDel(`borrador:${perfil.id}`);
    await recount();
    // 2) Si hay internet se sube de inmediato; si no, queda como guardado provisional y se sube sola al volver
    let subida = false;
    if (conexion) { const res = await syncPending(); subida = res.ok > 0 && res.failed === 0; await recount(); }
    setGuardado(subida ? "subida" : "provisional");
    setBusy(false);
  }

  const nombre = (lista: { id: string; nombre: string }[], id: string) => lista.find((x) => x.id === id)?.nombre ?? "—";
  const lote = jer.lotes.find((l) => l.id === d.lote);
  const catOrg = cat.filter((c) => c.organo_id === actualId);
  const enBucle = paso >= 2 && paso <= 4;

  if (guardado) {
    return (
      <div className="mx-auto max-w-xl space-y-4 rounded-3xl border bg-white p-10 text-center shadow-sm">
        <span className={`mx-auto grid h-16 w-16 place-items-center rounded-full ${guardado === "subida" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}><Check size={32} /></span>
        <h2 className="text-3xl font-extrabold">{guardado === "subida" ? "Necropsia guardada y sincronizada" : "Guardado provisional"}</h2>
        <p className="text-zinc-600">
          {guardado === "subida"
            ? "Ya está en la nube y disponible para tu equipo."
            : "No se detectó internet (o falló la subida). La necropsia está segura en este dispositivo y se subirá automáticamente cuando vuelva la conexión. No cierres sesión ni borres datos del navegador."}
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <button onClick={() => r.replace("/necropsias")} className="rounded-xl bg-[#0b6b57] px-6 py-3 font-semibold text-white">Ver necropsias</button>
          <button onClick={() => window.location.reload()} className="rounded-xl border px-6 py-3 font-semibold">Nueva necropsia</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-24">
      <div>
        <p className="text-xs font-bold tracking-[0.25em] text-emerald-700">REGISTRO SANITARIO</p>
        <h2 className="text-4xl font-extrabold">Nueva necropsia</h2>
        <p className="mt-1 text-zinc-600">Evalúa órgano por órgano. Funciona con o sin internet.</p>
      </div>

      <ol className="flex flex-wrap gap-2">
        {PASOS.map((p, i) => (
          <li key={p} className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${i === paso ? "bg-[#0b6b57] text-white" : i < paso ? "bg-emerald-100 text-emerald-800" : "bg-zinc-100 text-zinc-500"}`}>
            <span className="grid h-6 w-6 place-items-center rounded-full bg-white/30 text-xs">{i < paso ? <Check size={14} /> : i + 1}</span>{p}
          </li>
        ))}
      </ol>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="space-y-5 rounded-3xl border bg-white p-6 shadow-sm">
          <h3 className="text-3xl font-extrabold">{PASOS[paso]}{enBucle && actual ? ` · ${actual.nombre}` : ""}</h3>
          {enBucle && <p className="-mt-3 text-sm text-zinc-500">Órgano {idx + 1} de {orgSel.length}</p>}

          {paso === 0 && (
            <div className="grid gap-4 md:grid-cols-2">
              <p className="md:col-span-2 flex items-center gap-2 text-sm text-zinc-500"><Lock size={14} /> Los campos con candado se fijan según tu rol y tu empresa.</p>
              <label className="space-y-1"><span className="text-sm font-semibold">Compañía</span>
                <select className={campo} disabled={bloqCompania || unico(companias)} value={d.compania} onChange={(e) => set("compania", e.target.value, ["complejo", "granja", "caseta", "lote", "vet"])}>
                  <option value="">Selecciona…</option>{companias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select></label>
              <label className="space-y-1"><span className="text-sm font-semibold">Complejo</span>
                <select className={campo} disabled={unico(complejos) && !!d.complejo} value={d.complejo} onChange={(e) => set("complejo", e.target.value, ["granja", "caseta", "lote"])}>
                  <option value="">Selecciona…</option>{complejos.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select></label>
              <label className="space-y-1"><span className="text-sm font-semibold">Granja</span>
                <select className={campo} disabled={unico(granjas) && !!d.granja} value={d.granja} onChange={(e) => set("granja", e.target.value, ["caseta", "lote"])}>
                  <option value="">Selecciona…</option>{granjas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select></label>
              <label className="space-y-1"><span className="text-sm font-semibold">Caseta</span>
                <select className={campo} disabled={unico(casetas) && !!d.caseta} value={d.caseta} onChange={(e) => set("caseta", e.target.value, ["lote"])}>
                  <option value="">Selecciona…</option>{casetas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select></label>
              <label className="space-y-1"><span className="text-sm font-semibold">Lote</span>
                <select className={campo} value={d.lote} onChange={(e) => set("lote", e.target.value)}>
                  <option value="">Selecciona…</option>{lotes.map((l) => <option key={l.id} value={l.id}>{l.codigo_lote}</option>)}
                </select></label>
              <label className="space-y-1"><span className="text-sm font-semibold">Veterinario responsable</span>
                <select className={campo} disabled={bloqVet} value={d.vet} onChange={(e) => set("vet", e.target.value)}>
                  <option value="">Selecciona…</option>{vets.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                </select></label>
              <label className="space-y-1"><span className="text-sm font-semibold">Fecha y hora</span>
                <input type="datetime-local" className={campo} value={d.fecha} onChange={(e) => set("fecha", e.target.value)} /></label>
              <label className="space-y-1"><span className="text-sm font-semibold">Aves evaluadas</span>
                <input type="number" min={1} inputMode="numeric" className={campo} value={d.aves} onChange={(e) => set("aves", e.target.value)} /></label>
              <label className="space-y-1"><span className="text-sm font-semibold">Peso promedio (kg) · opcional</span>
                <input type="number" step="0.01" inputMode="decimal" className={campo} value={d.peso} onChange={(e) => set("peso", e.target.value)} /></label>
              <label className="space-y-1 md:col-span-2"><span className="text-sm font-semibold">Observaciones generales</span>
                <textarea rows={2} className={campo} value={d.obs} onChange={(e) => set("obs", e.target.value)} /></label>
            </div>
          )}

          {paso === 1 && (
            <div className="space-y-3">
              <p className="text-zinc-600">Elige los órganos a evaluar. Se revisarán uno por uno, en el orden en que los marques.</p>
              {!organos.length && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">No hay órganos en el catálogo local. Conéctate a internet una vez para descargarlos.</p>}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {organos.map((o) => {
                  const pos = orgSel.indexOf(o.id);
                  const on = pos >= 0;
                  return (
                    <button key={o.id} type="button" onClick={() => setOrgSel((s) => (on ? s.filter((x) => x !== o.id) : [...s, o.id]))}
                      className={`flex items-center gap-3 rounded-2xl border-2 p-4 text-left ${on ? "border-[#0b6b57] bg-emerald-50" : "border-zinc-200"}`}>
                      <span className={`grid h-10 w-10 place-items-center rounded-xl font-bold ${on ? "bg-[#0b6b57] text-white" : "bg-zinc-100 text-zinc-500"}`}>{on ? pos + 1 : "–"}</span>
                      <span className="font-semibold">{o.nombre}</span>
                    </button>
                  );
                })}
              </div>
              <button type="button" className="text-sm font-semibold text-emerald-700" onClick={() => setOrgSel(orgSel.length === organos.length ? [] : organos.map((o) => o.id))}>
                {orgSel.length === organos.length ? "Quitar todos" : "Seleccionar todos"}
              </button>
            </div>
          )}

          {paso === 2 && actual && (
            <div className="space-y-5">
              {(actual.guia_evaluar || actual.guia_normal) && (
                <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">
                  {actual.guia_normal && <p><b>Aspecto normal:</b> {actual.guia_normal}</p>}
                  {actual.guia_evaluar && <p className="mt-1"><b>Qué evaluar:</b> {actual.guia_evaluar}</p>}
                  {actual.guia_capturar && <p className="mt-1"><b>Qué capturar:</b> {actual.guia_capturar}</p>}
                </div>
              )}
              <Referencias organoId={actual.id} activas={da.sev === null ? [] : [da.sev]} />
              <div>
                <p className="mb-2 text-sm font-semibold">Severidad observada</p>
                <div className="grid grid-cols-4 gap-2">
                  {SEV.map((s) => (
                    <button key={s.n} type="button" onClick={() => upd({ sev: s.n, hallazgos: s.n === 0 ? [] : da.hallazgos })}
                      className={`rounded-xl border-2 p-3 text-center font-bold ${da.sev === s.n ? s.c + " bg-zinc-50 shadow" : "border-zinc-200 text-zinc-500"}`}>
                      <span className="block text-2xl">{s.n}</span><span className="text-xs">{s.t}</span>
                    </button>
                  ))}
                </div>
              </div>
              {da.sev !== null && da.sev > 0 && (
                <div>
                  <p className="mb-2 text-sm font-semibold">Hallazgos observados</p>
                  <div className="flex flex-wrap gap-2">
                    {catOrg.map((c) => {
                      const on = da.hallazgos.includes(c.id);
                      return (
                        <button key={c.id} type="button" onClick={() => upd({ hallazgos: on ? da.hallazgos.filter((x) => x !== c.id) : [...da.hallazgos, c.id] })}
                          className={`rounded-full border px-4 py-2 text-sm font-semibold ${on ? "border-[#0b6b57] bg-[#0b6b57] text-white" : "border-zinc-300"}`}>{c.nombre}</button>
                      );
                    })}
                    {!catOrg.length && <span className="text-sm text-zinc-500">Sin catálogo para este órgano; usa el comentario.</span>}
                  </div>
                </div>
              )}
              <label className="block space-y-1"><span className="text-sm font-semibold">Comentario</span>
                <textarea rows={2} className={campo} value={da.comentario} onChange={(e) => upd({ comentario: e.target.value })} /></label>
            </div>
          )}

          {paso === 3 && actual && (
            <div className="space-y-3">
              <p className="text-zinc-600">Fotografía de <b>{actual.nombre}</b> como evidencia visual (opcional).</p>
              <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void agregarFotos(e.target.files); e.target.value = ""; }} />
              <input ref={galRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void agregarFotos(e.target.files); e.target.value = ""; }} />
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={() => galRef.current?.click()} className="flex items-center gap-2 rounded-xl border px-5 py-3 font-semibold"><ImagePlus size={18} /> Subir foto</button>
                <button type="button" onClick={() => camRef.current?.click()} className="flex items-center gap-2 rounded-xl bg-[#0b6b57] px-5 py-3 font-semibold text-white"><Camera size={18} /> Tomar foto</button>
              </div>
              <Miniaturas fotos={da.fotos} quitar={(id) => upd({ fotos: da.fotos.filter((f) => f.id !== id) })} />
              {!da.fotos.length && <p className="text-sm text-zinc-400">Aún no hay fotos de este órgano.</p>}
            </div>
          )}

          {paso === 4 && actual && (
            <div className="space-y-4">
              <label className="block space-y-1"><span className="text-sm font-semibold">Diagnóstico preliminar</span>
                <textarea rows={2} className={campo} value={da.pre} onChange={(e) => upd({ pre: e.target.value })} /></label>
              <label className="block space-y-1"><span className="text-sm font-semibold">Diagnóstico final</span>
                <textarea rows={2} className={campo} value={da.fin} onChange={(e) => upd({ fin: e.target.value })} /></label>
              <label className="block space-y-1"><span className="text-sm font-semibold">Recomendaciones</span>
                <textarea rows={2} className={campo} value={da.rec} onChange={(e) => upd({ rec: e.target.value })} /></label>
              <div className="rounded-2xl bg-zinc-50 p-4">
                <p className="mb-3 font-semibold">¿Qué sigue?</p>
                <div className="flex flex-wrap gap-3">
                  {idx + 1 < orgSel.length && (
                    <button type="button" onClick={continuarConOtro} className="flex items-center gap-2 rounded-xl bg-[#0b6b57] px-5 py-3 font-semibold text-white">
                      Continuar con el siguiente órgano: {org(orgSel[idx + 1])?.nombre} <ArrowRight size={18} />
                    </button>
                  )}
                  <button type="button" onClick={terminarEvaluacion} className="rounded-xl border px-5 py-3 font-semibold">
                    {idx + 1 < orgSel.length ? "Terminar aquí e ir al resumen" : "Ir al resumen"}
                  </button>
                </div>
                {idx + 1 < orgSel.length && <p className="mt-2 text-xs text-zinc-500">Si terminas aquí, los órganos restantes no se incluirán en el registro.</p>}
              </div>
            </div>
          )}

          {paso === 5 && (
            <div className="space-y-5">
              <div className="grid gap-3 rounded-2xl bg-zinc-50 p-4 text-sm sm:grid-cols-2">
                <p><b>Compañía:</b> {nombre(companias, d.compania)}</p>
                <p><b>Granja / Caseta:</b> {nombre(jer.granjas, d.granja)} / {nombre(jer.casetas, d.caseta)}</p>
                <p><b>Lote:</b> {lote?.codigo_lote ?? "—"}</p>
                <p><b>Fecha:</b> {new Date(d.fecha).toLocaleString("es-MX")}</p>
                <p><b>Aves:</b> {d.aves}</p>
                <p><b>Veterinario:</b> {nombre(jer.vets, d.vet)}</p>
              </div>
              <div className="overflow-x-auto rounded-2xl border">
                <table className="w-full text-left text-sm">
                  <thead className="bg-zinc-50 text-xs uppercase text-zinc-500"><tr><th className="p-3">Órgano</th><th className="p-3">Severidad</th><th className="p-3">Hallazgo</th><th className="p-3">Fotos</th><th className="p-3">Diagnóstico</th></tr></thead>
                  <tbody>
                    {orgSel.map((oid) => {
                      const x = datos[oid] ?? vacio();
                      const s = SEV.find((v) => v.n === x.sev);
                      return (
                        <tr key={oid} className="border-t align-top">
                          <td className="p-3 font-semibold">{org(oid)?.nombre}</td>
                          <td className="p-3">{s ? `${s.n} · ${s.t}` : "Sin evaluar"}</td>
                          <td className="p-3">{x.hallazgos.map((h) => cat.find((c) => c.id === h)?.nombre).filter(Boolean).join(", ") || x.comentario || "—"}</td>
                          <td className="p-3">{x.fotos.length}</td>
                          <td className="p-3">{x.fin || x.pre || "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <label className="block space-y-1"><span className="text-sm font-semibold">Diagnóstico final de la necropsia (general)</span>
                <textarea rows={3} className={campo} value={dxGeneral} onChange={(e) => setDxGeneral(e.target.value)} /></label>
              <p className={`rounded-xl p-3 text-sm ${online ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>
                {online ? "Hay conexión: al guardar se subirá de inmediato." : "Sin conexión: se guardará de forma provisional en este equipo y se subirá sola al volver el internet."}
              </p>
            </div>
          )}

          {err && <p className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{err}</p>}

          <div className="flex justify-between pt-2">
            <button type="button" disabled={paso === 0} onClick={() => { if (paso === 2 && idx > 0) { setIdx((i) => i - 1); irPaso(4); } else irPaso(paso - 1); }} className="flex items-center gap-2 rounded-xl border px-5 py-3 font-semibold disabled:opacity-30">
              <ArrowLeft size={18} /> Atrás
            </button>
            {paso < 4 && (
              <button type="button" onClick={siguiente} className="flex items-center gap-2 rounded-xl bg-[#0b6b57] px-6 py-3 font-semibold text-white">Siguiente <ArrowRight size={18} /></button>
            )}
            {paso === 5 && (
              <button type="button" disabled={busy} onClick={guardar} className="rounded-xl bg-[#0b6b57] px-6 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Guardando…" : "Guardar necropsia"}</button>
            )}
          </div>
        </section>

        <aside className="space-y-4">
          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-xs font-bold tracking-[0.2em] text-zinc-500">REGISTRO EN CURSO</p>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-zinc-500">Compañía</dt><dd className="font-semibold">{d.compania ? nombre(companias, d.compania) : "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-zinc-500">Lote</dt><dd className="font-semibold">{lote?.codigo_lote ?? "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-zinc-500">Órganos</dt><dd className="font-semibold">{orgSel.length ? `${Math.min(idx + 1, orgSel.length)} de ${orgSel.length}` : "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-zinc-500">Paso</dt><dd className="font-semibold">{PASOS[paso]}</dd></div>
            </dl>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-zinc-100">
              <div className="h-full bg-[#0b6b57]" style={{ width: `${Math.round(((paso + 1) / PASOS.length) * 100)}%` }} />
            </div>
          </div>
          <EstadoSync />
        </aside>
      </div>
    </div>
  );
}
