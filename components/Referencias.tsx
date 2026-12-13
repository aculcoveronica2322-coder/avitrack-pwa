"use client";
import { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { cacheGet } from "@/lib/db";
import type { Ref } from "@/lib/sync";

export const SEV = [
  { n: 0, t: "Normal", c: "border-zinc-400" },
  { n: 1, t: "Leve", c: "border-emerald-500" },
  { n: 2, t: "Moderado", c: "border-amber-500" },
  { n: 3, t: "Severo", c: "border-rose-500" },
];

export function RefImagen({ path, className = "h-32 w-full", onClick }: { path: string | null; className?: string; onClick?: (url: string) => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true, creada: string | null = null;
    (async () => {
      if (!path) return setUrl(null);
      let blob = await cacheGet<Blob>(`refimg:${path}`);
      if (!blob && navigator.onLine) {
        const { data } = await supabase.storage.from("referencias").download(path);
        if (data) blob = data;
      }
      if (blob && vivo) { creada = URL.createObjectURL(blob); setUrl(creada); }
    })();
    return () => { vivo = false; if (creada) URL.revokeObjectURL(creada); };
  }, [path]);
  if (!url) return <div className={`${className} grid place-items-center rounded-lg bg-zinc-100 text-zinc-400`}><ImageOff size={22} /></div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" onClick={() => onClick?.(url)} className={`${className} cursor-zoom-in rounded-lg object-cover`} />;
}

export default function Referencias({ organoId, activas }: { organoId: string; activas: number[] }) {
  const [refs, setRefs] = useState<Ref[]>([]);
  const [grande, setGrande] = useState<string | null>(null);
  useEffect(() => { cacheGet<Ref[]>("referencias").then((r) => setRefs((r ?? []).filter((x) => x.organo_id === organoId))); }, [organoId]);
  return (
    <div>
      <p className="mb-2 text-xs font-bold tracking-[0.2em] text-zinc-500">REFERENCIA POR SEVERIDAD</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {SEV.map((s) => {
          const r = refs.find((x) => x.severidad === s.n);
          const on = activas.includes(s.n);
          return (
            <div key={s.n} className={`rounded-xl border-2 bg-white p-3 ${on ? s.c + " shadow-md" : "border-transparent ring-1 ring-zinc-200"}`}>
              <p className="mb-2 text-sm font-bold">{s.n} · {s.t}</p>
              <RefImagen path={r?.imagen_path ?? null} onClick={setGrande} />
              <p className="mt-2 text-xs text-zinc-600">{r?.descripcion ?? "Sin referencia cargada para este nivel."}</p>
            </div>
          );
        })}
      </div>
      {grande && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4" onClick={() => setGrande(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={grande} alt="" className="max-h-full max-w-full rounded-lg" />
        </div>
      )}
    </div>
  );
}
