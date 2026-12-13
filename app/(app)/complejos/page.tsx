"use client";
import Crud, { fmtFecha } from "@/components/Crud";
import { T } from "@/lib/tablas";

export default function Page() {
  return (
    <Crud modulo="complejos" singular="complejo" titulo="Complejos" table={T.complejos} autoCompania
      refs={{ companias: T.companias }}
      subtitulo="Administra los centros operativos y su ubicación."
      fields={[
        { key: "compania_id", label: "Compañía", type: "ref", ref: "companias", soloSuper: true, required: true },
        { key: "nombre", label: "Nombre del complejo", required: true, placeholder: "Ej. Complejo San José" },
        { key: "ubicacion", label: "Ubicación", placeholder: "Ej. Córdoba, Veracruz" },
      ]}
      columns={[
        { label: "Compañía", render: (r, R) => R.companias?.[r.compania_id]?.nombre ?? "—" },
        { label: "Complejo", render: (r) => <b>{r.nombre}</b> },
        { label: "Ubicación", render: (r) => r.ubicacion ?? "—" },
        { label: "Fecha alta", render: (r) => fmtFecha(r.fecha_alta) },
      ]}
      stats={(rows) => [
        { label: "Complejos registrados", value: rows.length },
        { label: "Compañías vinculadas", value: new Set(rows.map((r) => r.compania_id)).size },
        { label: "Altas este año", value: rows.filter((r) => new Date(r.fecha_alta).getFullYear() === new Date().getFullYear()).length },
      ]}
      buscar={(r) => `${r.nombre} ${r.ubicacion ?? ""}`} />
  );
}
