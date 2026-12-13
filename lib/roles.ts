export type Rol = "superadmin" | "admin" | "veterinario" | "supervisor" | "direccion";
export const ROLES: Rol[] = ["superadmin", "admin", "veterinario", "supervisor", "direccion"];
export const ROL_LABEL: Record<Rol, string> = {
  superadmin: "Superadmin",
  admin: "Administrador",
  veterinario: "Veterinario",
  supervisor: "Supervisor",
  direccion: "Dirección",
};

export type Modulo =
  | "dashboard" | "companias" | "complejos" | "granjas" | "casetas" | "lotes"
  | "necropsias" | "reportes" | "usuarios" | "referencias" | "configuracion";

// "w" = puede ver y editar · "r" = solo ver · ausente = el módulo ni aparece
const todos: Record<Modulo, "w"> = {
  dashboard: "w", companias: "w", complejos: "w", granjas: "w", casetas: "w", lotes: "w",
  necropsias: "w", reportes: "w", usuarios: "w", referencias: "w", configuracion: "w",
};
export const PERMISOS: Record<Rol, Partial<Record<Modulo, "r" | "w">>> = {
  superadmin: todos,
  admin: {
    dashboard: "r", complejos: "w", granjas: "w", casetas: "w", lotes: "w",
    necropsias: "w", reportes: "w", usuarios: "w", configuracion: "w",
  },
  veterinario: { dashboard: "r", necropsias: "w", reportes: "r", configuracion: "w" },
  supervisor: {
    dashboard: "r", complejos: "r", granjas: "r", casetas: "r", lotes: "w",
    necropsias: "w", reportes: "r", configuracion: "w",
  },
  direccion: {
    dashboard: "r", complejos: "r", granjas: "r", casetas: "r", lotes: "r",
    necropsias: "r", reportes: "r", configuracion: "w",
  },
};

export const MODULO_LABEL: Record<Modulo, string> = {
  dashboard: "Dashboard", companias: "Compañías", complejos: "Complejos", granjas: "Granjas",
  casetas: "Casetas", lotes: "Lotes", necropsias: "Necropsias", reportes: "Reportes",
  usuarios: "Usuarios y permisos", referencias: "Guías de referencia", configuracion: "Configuración",
};
export const ESPACIO: Modulo[] = ["dashboard", "companias", "complejos", "granjas", "casetas", "lotes", "necropsias"];
export const ADMIN: Modulo[] = ["reportes", "usuarios", "referencias", "configuracion"];

export const esRol = (r: string): r is Rol => (ROLES as string[]).includes(r);
