"use client";
import { createContext, useContext } from "react";
import type { Perfil } from "@/lib/sync";
import { PERMISOS, esRol, type Modulo } from "@/lib/roles";

const C = createContext<Perfil | null>(null);
export const SessionProvider = C.Provider;

export function useSession() {
  const perfil = useContext(C);
  if (!perfil) throw new Error("Sin sesión");
  const rol = esRol(perfil.rol) ? perfil.rol : null;
  return {
    perfil,
    rol,
    esSuper: rol === "superadmin",
    puede: (m: Modulo) => (rol ? PERMISOS[rol][m] === "w" : false),
  };
}
