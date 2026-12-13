import { openDB, type IDBPDatabase } from "idb";

export type HallazgoLocal = {
  id: string;
  organo_id: string;
  catalogo_hallazgo_id: string | null;
  severidad: number;
  comentario: string;
};
export type FotoLocal = {
  id: string;
  hallazgo_id: string | null;
  organo_id?: string | null;
  blob: Blob;
  descripcion: string;
};
export type DiagLocal = {
  id: string;
  organo_id: string | null;
  diagnostico_preliminar: string;
  diagnostico_final: string;
  recomendaciones: string;
};
export type NecropsiaLocal = {
  id: string;
  compania_id: string | null;
  lote_id: string;
  usuario_id: string;
  fecha_necropsia: string;
  numero_aves: number;
  peso_promedio: number | null;
  observaciones_generales: string;
  estatus: string;
  hallazgos: HallazgoLocal[];
  diagnostico?: {
    id: string;
    diagnostico_preliminar: string;
    diagnostico_final: string;
    recomendaciones: string;
  } | null; // formato anterior
  diagnosticos?: DiagLocal[];
  fotos: FotoLocal[];
  created_at: number;
  sync_error?: string;
};

let dbp: Promise<IDBPDatabase> | null = null;
export function db() {
  if (!dbp) {
    dbp = openDB("avitrack", 1, {
      upgrade(d) {
        d.createObjectStore("pending", { keyPath: "id" });
        d.createObjectStore("cache");
      },
    });
  }
  return dbp;
}

export async function cacheSet(key: string, value: unknown) {
  await (await db()).put("cache", value, key);
}
export async function cacheGet<T>(key: string): Promise<T | undefined> {
  return (await db()).get("cache", key);
}
export async function cacheDel(key: string) {
  await (await db()).delete("cache", key);
}
export async function pendingAll(): Promise<NecropsiaLocal[]> {
  return (await db()).getAll("pending");
}
export async function pendingPut(n: NecropsiaLocal) {
  await (await db()).put("pending", n);
}
export async function pendingDelete(id: string) {
  await (await db()).delete("pending", id);
}
