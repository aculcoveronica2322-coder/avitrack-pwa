"use client";
import Crud, { fmtFecha } from "@/components/Crud";
import { T } from "@/lib/tablas";

export default function Page() {
  return (
    <Crud modulo="lotes" singular="lote" titulo="Control de lotes" table={T.lotes}
      refs={{ casetas: T.casetas, granjas: T.granjas }}
      subtitulo="Administra el inventario productivo y la trazabilidad de cada lote."
      fields={[
        { key: "caseta_id", label: "Caseta", type: "ref", ref: "casetas", required: true,
          labelOf: (r, R) => `${R.granjas?.[r.granja_id]?.nombre ?? "?"} · ${r.nombre}` },
        { key: "codigo_lote", label: "Código de lote", required: true, placeholder: "Ej. L-24032" },
        { key: "edad_dias", label: "Edad (días)", type: "number" },
        { key: "linea_genetica", label: "Línea genética", type: "select",
          options: ["Ross 308", "Cobb 500", "Hy-Line Brown", "Hy-Line W-36", "Lohmann", "Otra"] },
        { key: "fecha_ingreso", label: "Fecha de ingreso", type: "date", required: true, def: () => new Date().toISOString().slice(0, 10) },
      ]}
      columns={[
        { label: "Código", render: (r) => <b>{r.codigo_lote}</b> },
        { label: "Edad", render: (r) => (r.edad_dias != null ? `${r.edad_dias} días` : "—") },
        { label: "Línea genética", render: (r) => r.linea_genetica ?? "—" },
        { label: "Caseta", render: (r, R) => {
            const c = R.casetas?.[r.caseta_id];
            return c ? `${R.granjas?.[c.granja_id]?.nombre ?? "?"} · ${c.nombre}` : "—";
          } },
        { label: "Ingreso", render: (r) => fmtFecha(r.fecha_ingreso) },
      ]}
      stats={(rows) => {
        const edades = rows.map((r) => r.edad_dias).filter((x) => typeof x === "number") as number[];
        return [
          { label: "Lotes registrados", value: rows.length },
          { label: "Líneas genéticas", value: new Set(rows.map((r) => r.linea_genetica).filter(Boolean)).size },
          { label: "Edad promedio", value: edades.length ? `${Math.round(edades.reduce((a, b) => a + b, 0) / edades.length)} días` : "—" },
        ];
      }}
      buscar={(r) => `${r.codigo_lote} ${r.linea_genetica ?? ""}`} />
  );
}
