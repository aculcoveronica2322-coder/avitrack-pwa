import { supabase } from "./supabase";
import { T } from "./tablas";
import { cacheGet, cacheSet, pendingAll, pendingDelete, pendingPut } from "./db";

export type Perfil = { id: string; compania_id: string | null; nombre: string; rol: string };
export type Compania = { id: string; nombre: string; logo_path?: string | null };
export type Complejo = { id: string; compania_id: string; nombre: string };
export type Granja = { id: string; complejo_id: string; nombre: string };
export type Caseta = { id: string; granja_id: string; nombre: string };
export type Lote = { id: string; compania_id: string | null; caseta_id: string; codigo_lote: string; edad_dias: number | null };
export type Vet = { id: string; nombre: string; compania_id: string | null; rol: string };
export type Jerarquia = {
  companias: Compania[]; complejos: Complejo[]; granjas: Granja[];
  casetas: Caseta[]; lotes: Lote[]; vets: Vet[];
};
export type Organo = {
  id: string; nombre: string; categoria: string | null; orden: number | null;
  guia_normal: string | null; guia_evaluar: string | null; guia_capturar: string | null;
};
export type Ref = { id: string; organo_id: string; severidad: number; descripcion: string | null; imagen_path: string | null };
export type CatHallazgo = { id: string; organo_id: string; nombre: string };
export type Reciente = {
  id: string; fecha_necropsia: string; numero_aves: number | null;
  estatus: string | null; lote_id: string; usuario_id: string | null;
};

export const JER_VACIA: Jerarquia = { companias: [], complejos: [], granjas: [], casetas: [], lotes: [], vets: [] };

export async function getPerfil(): Promise<Perfil | null> {
  const { data } = await supabase.auth.getSession(); // lee la sesión local: funciona offline
  const user = data.session?.user;
  if (!user) return null;
  if (navigator.onLine) {
    const { data: p } = await supabase
      .from(T.perfiles)
      .select("id,compania_id,nombre,rol")
      .eq("auth_user_id", user.id)
      .maybeSingle();
    if (p) {
      await cacheSet("perfil", p);
      return p as Perfil;
    }
  }
  return (await cacheGet<Perfil>("perfil")) ?? null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function sel<R>(tabla: string, cols: string, ajustar?: (q: any) => any): Promise<R[] | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q: any = supabase.from(tabla).select(cols);
  if (ajustar) q = ajustar(q);
  const { data, error } = await q;
  return error ? null : (data as R[]);
}

export async function refreshCatalogs() {
  if (!navigator.onLine) return;
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return;

  const [companias, complejos, granjas, casetas, lotes, vets, organos, cat, rec, refs] = await Promise.all([
    sel<Compania>(T.companias, "id,nombre,logo_path"),
    sel<Complejo>(T.complejos, "id,compania_id,nombre"),
    sel<Granja>(T.granjas, "id,complejo_id,nombre"),
    sel<Caseta>(T.casetas, "id,granja_id,nombre"),
    sel<Lote>(T.lotes, "id,compania_id,caseta_id,codigo_lote,edad_dias"),
    sel<Vet>(T.perfiles, "id,nombre,compania_id,rol"),
    sel<Organo>(T.organos, "id,nombre,categoria,orden,guia_normal,guia_evaluar,guia_capturar", (q) => q.order("nombre")),
    sel<CatHallazgo>(T.catalogo, "id,organo_id,nombre", (q) => q.order("nombre")),
    sel<Reciente>(T.necropsias, "id,fecha_necropsia,numero_aves,estatus,lote_id,usuario_id",
      (q) => q.order("fecha_necropsia", { ascending: false }).limit(30)),
    sel<Ref>(T.referencias, "id,organo_id,severidad,descripcion,imagen_path"),
  ]);

  const previa = (await cacheGet<Jerarquia>("jerarquia")) ?? JER_VACIA;
  await cacheSet("jerarquia", {
    companias: companias ?? previa.companias,
    complejos: complejos ?? previa.complejos,
    granjas: granjas ?? previa.granjas,
    casetas: casetas ?? previa.casetas,
    lotes: lotes ?? previa.lotes,
    vets: vets ?? previa.vets,
  } satisfies Jerarquia);
  if (companias) void cachearLogos(companias);
  if (organos) await cacheSet("organos", organos);
  if (cat) await cacheSet("catalogo", cat);
  if (rec) await cacheSet("recientes", rec);
  if (refs) {
    await cacheSet("referencias", refs);
    void cachearImagenes(refs); // en segundo plano, para verlas sin internet
  }
}

async function cachearLogos(cs: Compania[]) {
  for (const c of cs) {
    if (!c.logo_path) continue;
    const k = `logo:${c.logo_path}`;
    if (await cacheGet(k)) continue;
    const { data } = await supabase.storage.from("logos").download(c.logo_path);
    if (data) await cacheSet(k, data);
  }
}

async function cachearImagenes(refs: Ref[]) {
  for (const r of refs) {
    if (!r.imagen_path) continue;
    const k = `refimg:${r.imagen_path}`;
    if (await cacheGet(k)) continue;
    const { data } = await supabase.storage.from("referencias").download(r.imagen_path);
    if (data) await cacheSet(k, data);
  }
}

let running = false;
export async function syncPending(): Promise<{ ok: number; failed: number }> {
  if (running || !navigator.onLine) return { ok: 0, failed: 0 };
  running = true;
  let ok = 0,
    failed = 0;
  try {
    for (const n of await pendingAll()) {
      try {
        const { error: e1 } = await supabase.from(T.necropsias).upsert({
          id: n.id,
          compania_id: n.compania_id,
          lote_id: n.lote_id,
          usuario_id: n.usuario_id,
          fecha_necropsia: n.fecha_necropsia,
          numero_aves: n.numero_aves,
          peso_promedio: n.peso_promedio,
          observaciones_generales: n.observaciones_generales,
          estatus: n.estatus,
        });
        if (e1) throw e1;

        if (n.hallazgos.length) {
          const { error } = await supabase.from(T.hallazgos).upsert(
            n.hallazgos.map((h) => ({ ...h, necropsia_id: n.id }))
          );
          if (error) throw error;
        }
        const diags = [...(n.diagnosticos ?? []), ...(n.diagnostico ? [{ ...n.diagnostico, organo_id: null }] : [])];
        if (diags.length) {
          const { error } = await supabase.from(T.diagnosticos).upsert(diags.map((x) => ({ ...x, necropsia_id: n.id })));
          if (error) throw error;
        }
        for (const f of n.fotos) {
          const path = `${n.compania_id ?? "sin-empresa"}/${n.id}/${f.id}.jpg`;
          const up = await supabase.storage
            .from("evidencias")
            .upload(path, f.blob, { upsert: true, contentType: "image/jpeg" });
          if (up.error) throw up.error;
          const { error } = await supabase.from(T.fotografias).upsert({
            id: f.id,
            necropsia_id: n.id,
            hallazgo_id: f.hallazgo_id,
            organo_id: f.organo_id ?? null,
            url: path,
            descripcion: f.descripcion,
          });
          if (error) throw error;
        }
        await pendingDelete(n.id);
        ok++;
      } catch (err) {
        failed++;
        const msg = err instanceof Error ? err.message : (err as { message?: string })?.message ?? String(err);
        await pendingPut({ ...n, sync_error: msg });
      }
    }
  } finally {
    running = false;
  }
  if (ok) await refreshCatalogs();
  return { ok, failed };
}

export async function compressImage(file: File, max = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error("No se pudo comprimir"))), "image/jpeg", 0.8)
  );
}
