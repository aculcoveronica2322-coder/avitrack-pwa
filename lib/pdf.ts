import { jsPDF } from "jspdf";
import { supabase } from "./supabase";
import { T } from "./tablas";
import { cacheGet, type NecropsiaLocal } from "./db";
import type { CatHallazgo, Jerarquia, Organo } from "./sync";
import { logoDeCompania } from "./logos";
import type { Dim, Fila } from "./comparativo";

export type OrganoReporte = {
  nombre: string; sev: number | null; hallazgos: string[]; comentario: string;
  dx: { pre: string; fin: string; rec: string } | null; fotos: Blob[];
};
export type ReporteData = {
  id: string; compania_id: string | null; fecha: string; compania: string; complejo: string; granja: string; caseta: string; lote: string;
  veterinario: string; aves: number | null; peso: number | null; obs: string; estatus: string;
  organos: OrganoReporte[]; dxGeneral: string;
};

const SEV = ["0 · Normal", "1 · Leve", "2 · Moderado", "3 · Severo"];
const COLOR_SEV: [number, number, number][] = [[16, 185, 129], [16, 185, 129], [245, 158, 11], [225, 29, 72]];

/* ---------- contexto común (catálogos guardados en el equipo) ---------- */
async function ctx() {
  const jer = (await cacheGet<Jerarquia>("jerarquia")) ?? { companias: [], complejos: [], granjas: [], casetas: [], lotes: [], vets: [] };
  const organos = (await cacheGet<Organo[]>("organos")) ?? [];
  const cat = (await cacheGet<CatHallazgo[]>("catalogo")) ?? [];
  return { jer, organos, cat };
}
function ubicacion(jer: Jerarquia, loteId: string) {
  const lote = jer.lotes.find((l) => l.id === loteId);
  const cas = jer.casetas.find((c) => c.id === lote?.caseta_id);
  const gr = jer.granjas.find((g) => g.id === cas?.granja_id);
  const cx = jer.complejos.find((c) => c.id === gr?.complejo_id);
  const cp = jer.companias.find((c) => c.id === (lote?.compania_id ?? cx?.compania_id));
  return { compania_id: (lote?.compania_id ?? cx?.compania_id ?? null) as string | null, lote: lote?.codigo_lote ?? "—", caseta: cas?.nombre ?? "—", granja: gr?.nombre ?? "—", complejo: cx?.nombre ?? "—", compania: cp?.nombre ?? "—" };
}

/* ---------- origen 1: necropsia ya subida a Supabase ---------- */
export async function cargarReporteDB(id: string): Promise<ReporteData> {
  const { jer, organos, cat } = await ctx();
  const { data: n, error } = await supabase.from(T.necropsias).select("*").eq("id", id).single();
  if (error || !n) throw new Error(error?.message ?? "No se encontró la necropsia");
  const [h, dx, fo] = await Promise.all([
    supabase.from(T.hallazgos).select("*").eq("necropsia_id", id),
    supabase.from(T.diagnosticos).select("*").eq("necropsia_id", id),
    supabase.from(T.fotografias).select("*").eq("necropsia_id", id),
  ]);
  type Fila = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const hs = (h.data ?? []) as Fila[], ds = (dx.data ?? []) as Fila[], fs = (fo.data ?? []) as Fila[];
  const ids = [...new Set([...hs.map((x) => x.organo_id), ...ds.map((x) => x.organo_id), ...fs.map((x) => x.organo_id)].filter(Boolean))] as string[];
  ids.sort((a, b) => (organos.find((o) => o.id === a)?.orden ?? 99) - (organos.find((o) => o.id === b)?.orden ?? 99));

  const organosR: OrganoReporte[] = [];
  for (const oid of ids) {
    const hh = hs.filter((x) => x.organo_id === oid);
    const d = ds.find((x) => x.organo_id === oid);
    const fotos: Blob[] = [];
    for (const f of fs.filter((x) => x.organo_id === oid)) {
      const { data } = await supabase.storage.from("evidencias").download(f.url);
      if (data) fotos.push(data);
    }
    organosR.push({
      nombre: organos.find((o) => o.id === oid)?.nombre ?? "Órgano",
      sev: hh.length ? Math.max(...hh.map((x) => x.severidad ?? 0)) : null,
      hallazgos: hh.map((x) => cat.find((c) => c.id === x.catalogo_hallazgo_id)?.nombre).filter(Boolean) as string[],
      comentario: hh.map((x) => x.comentario).filter(Boolean).join(" · "),
      dx: d ? { pre: d.diagnostico_preliminar ?? "", fin: d.diagnostico_final ?? "", rec: d.recomendaciones ?? "" } : null,
      fotos,
    });
  }
  const general = ds.find((x) => !x.organo_id);
  const u = ubicacion(jer, n.lote_id);
  return {
    id, fecha: n.fecha_necropsia, ...u, veterinario: jer.vets.find((v) => v.id === n.usuario_id)?.nombre ?? "—",
    aves: n.numero_aves, peso: n.peso_promedio, obs: n.observaciones_generales ?? "", estatus: n.estatus ?? "",
    organos: organosR, dxGeneral: general?.diagnostico_final ?? "",
  };
}

/* ---------- origen 2: necropsia aún pendiente en el equipo (sirve sin internet) ---------- */
export async function cargarReporteLocal(n: NecropsiaLocal): Promise<ReporteData> {
  const { jer, organos, cat } = await ctx();
  const ids = [...new Set([...n.hallazgos.map((x) => x.organo_id), ...(n.diagnosticos ?? []).map((x) => x.organo_id), ...n.fotos.map((x) => x.organo_id)].filter(Boolean))] as string[];
  ids.sort((a, b) => (organos.find((o) => o.id === a)?.orden ?? 99) - (organos.find((o) => o.id === b)?.orden ?? 99));
  const u = ubicacion(jer, n.lote_id);
  return {
    id: n.id, fecha: n.fecha_necropsia, ...u, veterinario: jer.vets.find((v) => v.id === n.usuario_id)?.nombre ?? "—",
    aves: n.numero_aves, peso: n.peso_promedio, obs: n.observaciones_generales, estatus: `${n.estatus} (pendiente de sincronizar)`,
    organos: ids.map((oid) => {
      const hh = n.hallazgos.filter((x) => x.organo_id === oid);
      const d = (n.diagnosticos ?? []).find((x) => x.organo_id === oid);
      return {
        nombre: organos.find((o) => o.id === oid)?.nombre ?? "Órgano",
        sev: hh.length ? Math.max(...hh.map((x) => x.severidad)) : null,
        hallazgos: hh.map((x) => cat.find((c) => c.id === x.catalogo_hallazgo_id)?.nombre).filter(Boolean) as string[],
        comentario: hh.map((x) => x.comentario).filter(Boolean).join(" · "),
        dx: d ? { pre: d.diagnostico_preliminar, fin: d.diagnostico_final, rec: d.recomendaciones } : null,
        fotos: n.fotos.filter((f) => f.organo_id === oid).map((f) => f.blob),
      };
    }),
    dxGeneral: (n.diagnosticos ?? []).find((x) => !x.organo_id)?.diagnostico_final ?? n.diagnostico?.diagnostico_final ?? "",
  };
}

/* ---------- dibujo del PDF ---------- */
export async function encabezado(doc: jsPDF, titulo: string, linea1: string, linea2: string, companiaId: string | null) {
  const W = 210, M = 15;
  doc.setFillColor(7, 59, 51); doc.rect(0, 0, W, 28, "F");
  // Logo de AviTrack dibujado (no depende de archivos)
  doc.setFillColor(5, 150, 105); doc.roundedRect(M, 7, 14, 14, 3, 3, "F");
  doc.setDrawColor(255); doc.setLineWidth(0.7);
  const px: [number, number][] = [[2.5, 14.5], [5.5, 14.5], [7, 10], [9, 18], [10.5, 14.5], [11.5, 14.5]];
  for (let i = 0; i < px.length - 1; i++) doc.line(M + px[i][0], px[i][1], M + px[i + 1][0], px[i + 1][1]);
  doc.setLineWidth(0.2);
  doc.setTextColor(255); doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.text("AviTrack", M + 18, 14);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.text(titulo, M + 18, 21);
  // Logo de la empresa cliente (si tiene)
  const logo = await logoDeCompania(companiaId);
  let xDer = W - M;
  if (logo) {
    const im = await aDataUrl(logo);
    const cw = 40, ch = 20, esc = Math.min((cw - 4) / im.w, (ch - 4) / im.h);
    doc.setFillColor(255, 255, 255); doc.roundedRect(W - M - cw, 4, cw, ch, 2, 2, "F");
    doc.addImage(im.url, "PNG", W - M - cw + (cw - im.w * esc) / 2, 4 + (ch - im.h * esc) / 2, im.w * esc, im.h * esc);
    xDer = W - M - cw - 4;
  }
  doc.setFontSize(10); doc.text(linea1, xDer, 14, { align: "right" }); doc.text(linea2, xDer, 21, { align: "right" });
  doc.setTextColor(0); doc.setDrawColor(0);
}

export async function generarPDFComparativo(o: { dim: Dim; dimTexto: string; desde: string; hasta: string; filas: Fila[]; total: Fila; companiaId: string | null }) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210, M = 15;
  const cols = [M, M + 62, M + 80, M + 100, M + 124, M + 146];
  let y = 0;
  const cabecera = async (primera: boolean) => {
    if (primera) {
      await encabezado(doc, `Comparativo por ${o.dimTexto.toLowerCase()}`, `${o.desde} al ${o.hasta}`, `Generado ${new Date().toLocaleDateString("es-MX")}`, o.companiaId);
      y = 40;
    } else y = 20;
    doc.setFillColor(240, 247, 245); doc.rect(M, y - 5, W - M * 2, 8, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(0);
    ["Nombre", "Necropsias", "Aves", "% severas", "Sev. media", "Órgano más afectado"].forEach((t, i) => doc.text(t, cols[i] + 1, y));
    y += 8;
  };
  await cabecera(true);
  const fila = (f: Fila, negrita = false) => {
    const nom = doc.splitTextToSize(f.nombre, 58) as string[];
    const alto = Math.max(nom.length * 4.4, 6);
    doc.setFont("helvetica", negrita ? "bold" : "normal"); doc.setFontSize(9);
    doc.text(nom, cols[0] + 1, y);
    doc.text(String(f.n), cols[1] + 1, y); doc.text(f.aves.toLocaleString("es-MX"), cols[2] + 1, y);
    if (f.pctSev >= 30) doc.setTextColor(225, 29, 72); else if (f.pctSev >= 10) doc.setTextColor(217, 119, 6);
    doc.text(`${f.pctSev}%`, cols[3] + 1, y); doc.setTextColor(0);
    doc.text(String(f.sevProm), cols[4] + 1, y);
    doc.text(f.organoTop, cols[5] + 1, y);
    y += alto; doc.setDrawColor(228); doc.line(M, y - 3.5, W - M, y - 3.5);
  };
  for (const f of o.filas) {
    if (y > 276) { doc.addPage(); await cabecera(false); }
    fila(f);
  }
  if (y > 276) { doc.addPage(); await cabecera(false); }
  fila(o.total, true);
  const n = doc.getNumberOfPages();
  for (let p = 1; p <= n; p++) {
    doc.setPage(p); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(130);
    doc.text("AviTrack · % severas = necropsias con al menos un hallazgo de severidad 3", M, 291);
    doc.text(`Página ${p} de ${n}`, W - M, 291, { align: "right" });
  }
  doc.save(`Comparativo ${o.dimTexto} ${o.desde} a ${o.hasta}.pdf`);
}
async function aDataUrl(b: Blob): Promise<{ url: string; w: number; h: number }> {
  const url: string = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(b); });
  const bmp = await createImageBitmap(b);
  return { url, w: bmp.width, h: bmp.height };
}

export async function generarPDF(d: ReporteData): Promise<void> {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210, M = 15, AN = W - M * 2;
  let y = 0;
  const verde: [number, number, number] = [11, 107, 87];

  const nuevaPagina = () => { doc.addPage(); y = M + 5; };
  const hay = (alto: number) => { if (y + alto > 282) nuevaPagina(); };
  const parrafo = (txt: string, x: number, ancho: number, tam = 10, estilo: "normal" | "bold" = "normal") => {
    doc.setFont("helvetica", estilo); doc.setFontSize(tam);
    const lineas = doc.splitTextToSize(txt, ancho) as string[];
    for (const l of lineas) { hay(5); doc.text(l, x, y); y += tam * 0.45 + 1; }
  };
  const titulo = (t: string) => {
    hay(14); y += 3;
    doc.setFillColor(...verde); doc.rect(M, y - 4.5, 2, 6, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(7, 59, 51); doc.text(t, M + 4, y); doc.setTextColor(0); y += 6;
  };

  await encabezado(doc, "Reporte de necropsia", `Folio ${d.id.slice(0, 8).toUpperCase()}`, new Date(d.fecha).toLocaleString("es-MX"), d.compania_id);
  y = 38;

  // Datos generales
  titulo("Datos generales");
  const datos: [string, string][] = [
    ["Compañía", d.compania], ["Complejo", d.complejo], ["Granja", d.granja], ["Caseta", d.caseta],
    ["Lote", d.lote], ["Veterinario", d.veterinario], ["Aves evaluadas", String(d.aves ?? "—")],
    ["Peso promedio", d.peso ? `${d.peso} kg` : "—"],
  ];
  datos.forEach(([k, v], i) => {
    const x = M + (i % 2) * (AN / 2), yy = y + Math.floor(i / 2) * 7;
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(110); doc.text(k.toUpperCase(), x, yy);
    doc.setFont("helvetica", "normal"); doc.setFontSize(11); doc.setTextColor(0); doc.text(String(v), x + 32, yy);
  });
  y += Math.ceil(datos.length / 2) * 7 + 2;
  if (d.obs) { parrafo(`Observaciones: ${d.obs}`, M, AN, 10); }

  // Resumen por órgano (tabla)
  titulo("Resumen de órganos evaluados");
  const cols = [M, M + 45, M + 80, M + 150];
  doc.setFillColor(240, 247, 245); doc.rect(M, y - 4, AN, 7, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(9);
  ["Órgano", "Severidad", "Hallazgos", "Fotos"].forEach((t, i) => doc.text(t, cols[i] + 1, y));
  y += 7;
  for (const o of d.organos) {
    const txt = (o.hallazgos.join(", ") || o.comentario || "—");
    const lineas = doc.splitTextToSize(txt, 66) as string[];
    const alto = Math.max(lineas.length * 4.2, 6);
    hay(alto + 2);
    doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.text(o.nombre, cols[0] + 1, y);
    if (o.sev !== null) { doc.setTextColor(...COLOR_SEV[o.sev]); doc.text(SEV[o.sev], cols[1] + 1, y); doc.setTextColor(0); } else doc.text("—", cols[1] + 1, y);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.text(lineas, cols[2] + 1, y);
    doc.text(String(o.fotos.length), cols[3] + 1, y);
    y += alto + 1; doc.setDrawColor(228); doc.line(M, y - 3, W - M, y - 3);
  }

  // Detalle por órgano
  for (const o of d.organos) {
    const necesita = o.dx || o.fotos.length || o.comentario;
    if (!necesita) continue;
    titulo(o.nombre + (o.sev !== null ? `  ·  ${SEV[o.sev]}` : ""));
    if (o.comentario) parrafo(`Comentario: ${o.comentario}`, M, AN);
    if (o.dx?.pre) parrafo(`Diagnóstico preliminar: ${o.dx.pre}`, M, AN);
    if (o.dx?.fin) parrafo(`Diagnóstico final: ${o.dx.fin}`, M, AN, 10, "bold");
    if (o.dx?.rec) parrafo(`Recomendaciones: ${o.dx.rec}`, M, AN);
    const imgs = await Promise.all(o.fotos.map(aDataUrl));
    const ancho = 85;
    for (let i = 0; i < imgs.length; i += 2) {
      const fila = imgs.slice(i, i + 2).map((im) => { const h = Math.min(ancho * (im.h / im.w), 70); return { im, w: Math.min(ancho, h * (im.w / im.h)), h }; });
      const alto = Math.max(...fila.map((f) => f.h));
      hay(alto + 4);
      fila.forEach((f, j) => doc.addImage(f.im.url, "JPEG", M + j * (ancho + 5), y, f.w, f.h));
      y += alto + 4;
    }
  }

  if (d.dxGeneral) { titulo("Diagnóstico final de la necropsia"); parrafo(d.dxGeneral, M, AN, 11); }

  // Pie de página con numeración
  const n = doc.getNumberOfPages();
  for (let p = 1; p <= n; p++) {
    doc.setPage(p); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(130);
    doc.text(`AviTrack · Estatus: ${d.estatus || "—"}`, M, 291);
    doc.text(`Página ${p} de ${n}`, W - M, 291, { align: "right" });
  }
  doc.save(`Necropsia ${d.lote} ${new Date(d.fecha).toISOString().slice(0, 10)}.pdf`);
}
