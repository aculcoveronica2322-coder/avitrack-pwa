"use client";
import { useEffect, useState } from "react";
import { logoDeCompania } from "@/lib/logos";

export default function LogoEmpresa({ companiaId, className = "h-10", refresco }: { companiaId: string | null | undefined; className?: string; refresco?: unknown }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true, u: string | null = null;
    logoDeCompania(companiaId).then((b) => { if (b && vivo) { u = URL.createObjectURL(b); setUrl(u); } else if (vivo) setUrl(null); });
    return () => { vivo = false; if (u) URL.revokeObjectURL(u); };
  }, [companiaId, refresco]);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt="Logo de la empresa" className={`${className} w-auto object-contain`} /> : null;
}
