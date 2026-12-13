"use client";
import Crud, { fmtFecha } from "@/components/Crud";
import { T } from "@/lib/tablas";

export default function Page() {
  return (
    <Crud modulo="companias" singular="compañía" titulo="Compañías" table={T.companias}
      subtitulo="Cada compañía tiene sus propios usuarios y datos, aislados de las demás."
      fields={[
        { key: "nombre", label: "Nombre", required: true, placeholder: "Ej. Avícola del Centro" },
        { key: "estatus", label: "Estatus", type: "select", options: ["Activo", "Inactivo"], def: () => "Activo" },
      ]}
      columns={[
        { label: "Compañía", render: (r) => <b>{r.nombre}</b> },
        { label: "Estatus", render: (r) => r.estatus },
        { label: "Fecha alta", render: (r) => fmtFecha(r.fecha_alta) },
      ]}
      stats={(rows) => [
        { label: "Compañías", value: rows.length },
        { label: "Activas", value: rows.filter((r) => r.estatus === "Activo").length },
      ]}
      buscar={(r) => r.nombre ?? ""} />
  );
}
