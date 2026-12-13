"use client";
import Crud, { fmtFecha } from "@/components/Crud";
import { T } from "@/lib/tablas";

export default function Page() {
  return (
    <Crud modulo="granjas" singular="granja" titulo="Granjas" table={T.granjas}
      refs={{ complejos: T.complejos }}
      subtitulo="Granjas que pertenecen a cada complejo."
      fields={[
        { key: "complejo_id", label: "Complejo", type: "ref", ref: "complejos", required: true },
        { key: "nombre", label: "Nombre de la granja", required: true, placeholder: "Ej. La Esperanza" },
        { key: "ubicacion", label: "Ubicación", placeholder: "Ej. Coatzacoalcos, Veracruz" },
      ]}
      columns={[
        { label: "Complejo", render: (r, R) => R.complejos?.[r.complejo_id]?.nombre ?? "—" },
        { label: "Granja", render: (r) => <b>{r.nombre}</b> },
        { label: "Ubicación", render: (r) => r.ubicacion ?? "—" },
        { label: "Fecha alta", render: (r) => fmtFecha(r.fecha_alta) },
      ]}
      stats={(rows) => [
        { label: "Granjas", value: rows.length },
        { label: "Complejos con granjas", value: new Set(rows.map((r) => r.complejo_id)).size },
        { label: "Nuevas este año", value: rows.filter((r) => new Date(r.fecha_alta).getFullYear() === new Date().getFullYear()).length },
      ]}
      buscar={(r) => `${r.nombre} ${r.ubicacion ?? ""}`} />
  );
}
