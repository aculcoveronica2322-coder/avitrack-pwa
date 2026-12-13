"use client";
import Crud, { fmtFecha } from "@/components/Crud";
import { T } from "@/lib/tablas";

export default function Page() {
  return (
    <Crud modulo="casetas" singular="caseta" titulo="Casetas" table={T.casetas}
      refs={{ granjas: T.granjas }}
      subtitulo="Administra la capacidad de cada unidad de producción."
      fields={[
        { key: "granja_id", label: "Granja", type: "ref", ref: "granjas", required: true },
        { key: "nombre", label: "Nombre de la caseta", required: true, placeholder: "Ej. Norte 01" },
        { key: "capacidad", label: "Capacidad (aves)", type: "number" },
      ]}
      columns={[
        { label: "Granja", render: (r, R) => R.granjas?.[r.granja_id]?.nombre ?? "—" },
        { label: "Caseta", render: (r) => <b>{r.nombre}</b> },
        { label: "Capacidad", render: (r) => (r.capacidad != null ? `${Number(r.capacidad).toLocaleString("es-MX")} aves` : "—") },
        { label: "Fecha alta", render: (r) => fmtFecha(r.fecha_alta) },
      ]}
      stats={(rows) => [
        { label: "Casetas", value: rows.length },
        { label: "Capacidad total", value: rows.reduce((a, r) => a + (r.capacidad ?? 0), 0).toLocaleString("es-MX"), hint: "aves estimadas" },
        { label: "Último alta", value: rows[0] ? fmtFecha(rows[0].fecha_alta) : "—", hint: rows[0]?.nombre },
      ]}
      buscar={(r) => r.nombre ?? ""} />
  );
}
