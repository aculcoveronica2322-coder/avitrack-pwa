import { supabase } from "./supabase";
import { cacheGet, cacheSet } from "./db";
import type { Jerarquia } from "./sync";

/** Logo de la empresa (blob PNG/JPG) desde el equipo o, si hay internet, desde Storage. */
export async function logoDeCompania(companiaId: string | null | undefined): Promise<Blob | null> {
  if (!companiaId) return null;
  const jer = await cacheGet<Jerarquia>("jerarquia");
  const path = jer?.companias.find((c) => c.id === companiaId)?.logo_path;
  if (!path) return null;
  const k = `logo:${path}`;
  const guardado = await cacheGet<Blob>(k);
  if (guardado) return guardado;
  if (!navigator.onLine) return null;
  const { data } = await supabase.storage.from("logos").download(path);
  if (data) { await cacheSet(k, data); return data; }
  return null;
}

/** Reduce y convierte a PNG conservando transparencia (jsPDF no lee webp/svg). */
export async function prepararLogo(file: File, max = 600): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const esc = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * esc); c.height = Math.round(bmp.height * esc);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("No se pudo procesar el logo"))), "image/png"));
}
