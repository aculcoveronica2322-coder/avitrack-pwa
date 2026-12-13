-- ============================================================
-- AviTrack · 05 FLUJO POR ÓRGANO + REFERENCIAS DE SEVERIDAD (0-3)
-- Ejecutar completo en SQL Editor (es seguro repetirlo).
-- ============================================================

-- 1) Orden de órganos y vínculo órgano ↔ fotos / diagnósticos
alter table organos      add column if not exists orden int;
alter table fotografias  add column if not exists organo_id uuid references organos(id) on delete set null;
alter table diagnosticos add column if not exists organo_id uuid references organos(id) on delete set null;

-- Escala nueva: 0 Normal · 1 Leve · 2 Moderado · 3 Severo
-- (se retira cualquier restricción anterior de rango sobre hallazgos.severidad)
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.hallazgos'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%severidad%'
  loop
    execute format('alter table hallazgos drop constraint %I', c.conname);
  end loop;
end $$;
alter table hallazgos add constraint hallazgos_severidad_0_3 check (severidad between 0 and 3) not valid;

-- 2) Tabla de referencias
create table if not exists referencias_severidad (
  id uuid primary key default gen_random_uuid(),
  organo_id uuid not null references organos(id) on delete cascade,
  severidad int not null check (severidad between 0 and 3),
  descripcion text,
  imagen_path text,
  unique (organo_id, severidad)
);
alter table referencias_severidad enable row level security;
drop policy if exists ref_ver on referencias_severidad;
drop policy if exists ref_admin on referencias_severidad;
create policy ref_ver   on referencias_severidad for select using (auth.role() = 'authenticated');
create policy ref_admin on referencias_severidad for all using (es_superadmin()) with check (es_superadmin());

-- 3) Bucket privado de imágenes de referencia
insert into storage.buckets (id, name, public) values ('referencias', 'referencias', false)
on conflict (id) do nothing;
drop policy if exists ref_img_ver on storage.objects;
drop policy if exists ref_img_admin on storage.objects;
create policy ref_img_ver   on storage.objects for select using (bucket_id = 'referencias' and auth.role() = 'authenticated');
create policy ref_img_admin on storage.objects for all
  using (bucket_id = 'referencias' and es_superadmin())
  with check (bucket_id = 'referencias' and es_superadmin());

-- 4) Orden del flujo (los 9 de tu diseño primero; el resto después)
update organos o set orden = v.orden
from (values
 ('Hígado',1),('Corazón y pericardio',2),('Pulmones',3),('Bazo',4),('Bolsa de Fabricio',5),
 ('Proventrículo y molleja',6),('Intestino delgado',7),('Ciegos',8)
) as v(nombre, orden)
where o.nombre = v.nombre;
update organos set orden = 20 where orden is null;

-- 5) Textos de referencia BORRADOR (deben ser revisados por el equipo veterinario).
--    Las imágenes se suben desde la app: menú "Guías de referencia".
insert into referencias_severidad (organo_id, severidad, descripcion)
select o.id, v.sev, v.txt
from (values
 ('Hígado',0,'Color marrón rojizo uniforme, borde afilado, superficie lisa y brillante.'),
 ('Hígado',1,'Ligero aumento de tamaño o palidez focal; puntos blanquecinos escasos.'),
 ('Hígado',2,'Hepatomegalia evidente, color pálido o moteado, focos necróticos múltiples o perihepatitis leve.'),
 ('Hígado',3,'Muy aumentado, friable, necrosis extensa o perihepatitis fibrinosa marcada.'),
 ('Corazón y pericardio',0,'Pericardio transparente y delgado; corazón cónico sin líquido ni exudado.'),
 ('Corazón y pericardio',1,'Ligero aumento de líquido pericárdico o petequias aisladas.'),
 ('Corazón y pericardio',2,'Líquido pericárdico turbio o fibrina localizada; dilatación moderada.'),
 ('Corazón y pericardio',3,'Pericarditis fibrinosa extensa, corazón muy dilatado o con depósitos de uratos.'),
 ('Pulmones',0,'Rosados, esponjosos y simétricos; sin áreas firmes.'),
 ('Pulmones',1,'Congestión leve, color rojizo difuso sin consolidación.'),
 ('Pulmones',2,'Áreas de consolidación o nódulos focales; congestión marcada.'),
 ('Pulmones',3,'Consolidación extensa, placas o nódulos múltiples; pulmón no flota.'),
 ('Bazo',0,'Pequeño, redondo, marrón rojizo, superficie lisa.'),
 ('Bazo',1,'Ligero aumento de tamaño, moteado discreto.'),
 ('Bazo',2,'Esplenomegalia moderada con moteado o focos blanquecinos.'),
 ('Bazo',3,'Muy aumentado o atrofiado, con necrosis o múltiples focos.'),
 ('Bolsa de Fabricio',0,'Tamaño acorde a la edad, pliegues visibles, sin exudado.'),
 ('Bolsa de Fabricio',1,'Ligera inflamación o edema, hemorragias puntiformes aisladas.'),
 ('Bolsa de Fabricio',2,'Aumentada con edema, exudado gelatinoso o hemorragias moderadas.'),
 ('Bolsa de Fabricio',3,'Hemorrágica, necrótica o claramente atrófica.'),
 ('Proventrículo y molleja',0,'Proventrículo sin hemorragias; molleja con cutícula íntegra y verdosa/amarilla.'),
 ('Proventrículo y molleja',1,'Hemorragias puntiformes o erosión leve de la cutícula.'),
 ('Proventrículo y molleja',2,'Proventrículo engrosado o con hemorragias evidentes; erosiones de molleja.'),
 ('Proventrículo y molleja',3,'Úlceras, necrosis o dilatación marcada; cutícula severamente dañada.'),
 ('Intestino delgado',0,'Pared delgada, contenido normal, sin gas ni lesiones en mucosa.'),
 ('Intestino delgado',1,'Contenido ligeramente líquido o gaseoso; mucosa levemente enrojecida.'),
 ('Intestino delgado',2,'Enteritis moderada, contenido espumoso o mucoso, pared adelgazada.'),
 ('Intestino delgado',3,'Enteritis hemorrágica o necrótica, pared friable, contenido sanguinolento.'),
 ('Ciegos',0,'Contenido pastoso normal, pared íntegra.'),
 ('Ciegos',1,'Contenido algo líquido o espumoso.'),
 ('Ciegos',2,'Contenido espumoso con restos de moco o sangre; pared engrosada.'),
 ('Ciegos',3,'Núcleo caseoso o sangre abundante; pared necrótica.')
) as v(nombre, sev, txt)
join organos o on o.nombre = v.nombre
on conflict (organo_id, severidad) do nothing;
