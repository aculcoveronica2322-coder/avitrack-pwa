import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const ROLES = ["superadmin", "admin", "veterinario", "supervisor", "direccion"];

export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !service) {
    return NextResponse.json({ error: "Falta SUPABASE_SERVICE_ROLE_KEY en el servidor (.env.local / Vercel)." }, { status: 500 });
  }
  const admin = createClient(url, service, { auth: { persistSession: false } });

  const token = (req.headers.get("authorization") ?? "").replace("Bearer ", "");
  const { data: u } = await admin.auth.getUser(token);
  if (!u.user) return NextResponse.json({ error: "Sesión no válida" }, { status: 401 });

  const { data: quien } = await admin.from("perfiles").select("rol,compania_id").eq("auth_user_id", u.user.id).maybeSingle();
  if (!quien || !["superadmin", "admin"].includes(quien.rol)) {
    return NextResponse.json({ error: "No tienes permiso para crear usuarios" }, { status: 403 });
  }

  const b = await req.json();
  const correo = String(b.correo ?? "").trim().toLowerCase();
  const nombre = String(b.nombre ?? "").trim();
  const password = String(b.password ?? "");
  const rol = String(b.rol ?? "");
  let compania_id: string | null = b.compania_id || null;

  if (!correo || !nombre || password.length < 8) return NextResponse.json({ error: "Correo, nombre y contraseña (mínimo 8 caracteres) son obligatorios" }, { status: 400 });
  if (!ROLES.includes(rol)) return NextResponse.json({ error: "Rol no válido" }, { status: 400 });
  if (quien.rol === "admin") {
    if (rol === "superadmin") return NextResponse.json({ error: "Un administrador no puede crear superadmins" }, { status: 403 });
    compania_id = quien.compania_id; // un admin solo crea usuarios de SU empresa
  } else if (rol !== "superadmin" && !compania_id) {
    return NextResponse.json({ error: "Selecciona la compañía del usuario" }, { status: 400 });
  }
  if (rol === "superadmin") compania_id = null;

  const { data: nuevo, error: e1 } = await admin.auth.admin.createUser({ email: correo, password, email_confirm: true });
  if (e1 || !nuevo.user) return NextResponse.json({ error: e1?.message ?? "No se pudo crear el usuario" }, { status: 400 });

  const { error: e2 } = await admin.from("perfiles").insert({ auth_user_id: nuevo.user.id, compania_id, nombre, correo, rol });
  if (e2) {
    await admin.auth.admin.deleteUser(nuevo.user.id);
    return NextResponse.json({ error: e2.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
