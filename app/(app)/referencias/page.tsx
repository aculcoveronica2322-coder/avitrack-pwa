"use client";
import { useEffect, useState } from "react";
import { ImagePlus, Save } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { T } from "@/lib/tablas";
import { cacheGet } from "@/lib/db";
import { compressImage, refreshCatalogs, type Organo, type Ref } from "@/lib/sync";
import { useSession } from "@/components/Session";
import { RefImagen, SEV } from "@/components/Referencias";

export default function GuiasReferencia() {
  const { esSuper } = useSession();
  const [organos, setOrganos] = useState<Organo[]>([]);
  const [sel, setSel] = useState("");
  const [refs, setRefs] = useState<Ref[]>([]);
  const [msg, setMsg] = useState("");

  async function cargar() {
    const o = ((await cacheGet<Organo[]>("organos")) ?? []).sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99));
    setOrganos(o);
    setSel((s) => s || o[0]?.id || "");
    const { data } = await supabase.from(T.referencias).select("id,organo_id,severidad,descripcion,imagen_path");
    setRefs((data as Ref[]) ?? []);
  }
  useEffect(() => { void cargar(); }, []);

  const get = (sev: number) => refs.find((r) => r.organo_id === sel && r.severidad === sev);

  async function guardar(sev: number, descripcion: string, file?: File) {
    setMsg("");
    const prev = get(sev);
    let imagen_path = prev?.imagen_path ?? null;
    if (file) {
      const blob = await compressImage(file, 1200);
      imagen_path = `${sel}/${sev}-${Date.now()}.jpg`;
      const up = await supabase.storage.from("referencias").upload(imagen_path, blob, { contentType: "image/jpeg" });
      if (up.error) return setMsg(up.error.message);
    }
    const { error } = await supabase.from(T.referencias).upsert(
      { organo_id: sel, severidad: sev, descripcion, imagen_path },
      { onConflict: "organo_id,severidad" }
    );
    if (error) return setMsg(error.message);
    setMsg("Guardado.");
    await refreshCatalogs();
    await cargar();
  }

  if (!esSuper) return <p className="rounded-xl bg-amber-50 p-4">Solo el superadmin edita las guías de referencia.</p>;
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-4xl font-extrabold">Guías de referencia</h2>
        <p className="text-zinc-600">Imagen y texto de cada severidad por órgano. Es lo que ve el veterinario durante la necropsia (también sin internet).</p>
      </div>
      <select className="rounded-xl border bg-white p-3" value={sel} onChange={(e) => setSel(e.target.value)}>
        {organos.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
      </select>
      {msg && <p className="text-sm font-semibold text-emerald-700">{msg}</p>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {SEV.map((s) => <Tarjeta key={`${sel}-${s.n}-${get(s.n)?.imagen_path}`} sev={s} ref0={get(s.n)} onSave={(t, f) => guardar(s.n, t, f)} />)}
      </div>
    </div>
  );
}

function Tarjeta({ sev, ref0, onSave }: { sev: { n: number; t: string }; ref0?: Ref; onSave: (t: string, f?: File) => void }) {
  const [t, setT] = useState(ref0?.descripcion ?? "");
  const [f, setF] = useState<File>();
  return (
    <div className="space-y-3 rounded-2xl border bg-white p-4">
      <p className="font-bold">{sev.n} · {sev.t}</p>
      <RefImagen path={ref0?.imagen_path ?? null} className="h-40 w-full" />
      <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-emerald-700">
        <ImagePlus size={16} /> {f ? f.name : "Cambiar imagen"}
        <input type="file" accept="image/*" className="hidden" onChange={(e) => setF(e.target.files?.[0])} />
      </label>
      <textarea rows={4} className="w-full rounded-xl border p-2 text-sm" value={t} onChange={(e) => setT(e.target.value)} />
      <button onClick={() => onSave(t, f)} className="flex items-center gap-2 rounded-xl bg-[#0b6b57] px-4 py-2 text-sm font-semibold text-white"><Save size={14} /> Guardar</button>
    </div>
  );
}
