-- ============================================================
-- AviTrack · 01 ESQUEMA (multiempresa)
-- Se puede ejecutar varias veces: no borra datos existentes.
-- Supabase > SQL Editor > New query > pegar > Run
-- ============================================================
create extension if not exists pgcrypto;

create table if not exists companias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  estatus text not null default 'activa',
  fecha_alta timestamptz not null default now()
);

create table if not exists perfiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid references auth.users(id) on delete cascade,
  compania_id uuid references companias(id),
  nombre text not null,
  correo text,
  rol text not null
);
alter table perfiles alter column compania_id drop not null;   -- superadmin no pertenece a una empresa
create unique index if not exists perfiles_auth_user_uk on perfiles(auth_user_id);
alter table perfiles drop constraint if exists perfiles_rol_chk;
alter table perfiles add constraint perfiles_rol_chk
  check (rol in ('superadmin','admin','veterinario','supervisor','direccion')) not valid;

create table if not exists complejos (
  id uuid primary key default gen_random_uuid(),
  compania_id uuid not null references companias(id),
  nombre text not null, ubicacion text, fecha_alta timestamptz not null default now()
);
create table if not exists granjas (
  id uuid primary key default gen_random_uuid(),
  complejo_id uuid not null references complejos(id),
  nombre text not null, ubicacion text, fecha_alta timestamptz not null default now()
);
create table if not exists casetas (
  id uuid primary key default gen_random_uuid(),
  granja_id uuid not null references granjas(id),
  nombre text not null, capacidad int, fecha_alta timestamptz not null default now()
);
create table if not exists lotes (
  id uuid primary key default gen_random_uuid(),
  compania_id uuid references companias(id),
  caseta_id uuid not null references casetas(id),
  codigo_lote text not null, edad_dias int, linea_genetica text,
  fecha_ingreso date, fecha_alta timestamptz not null default now()
);
create table if not exists necropsias (
  id uuid primary key default gen_random_uuid(),
  compania_id uuid references companias(id),
  lote_id uuid not null references lotes(id),
  usuario_id uuid references perfiles(id),
  fecha_necropsia timestamptz not null default now(),
  numero_aves int, peso_promedio numeric, observaciones_generales text,
  estatus text not null default 'borrador'
);
create table if not exists organos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null, categoria text
);
create table if not exists catalogo_hallazgos (
  id uuid primary key default gen_random_uuid(),
  organo_id uuid not null references organos(id),
  nombre text not null, descripcion text
);
create table if not exists hallazgos (
  id uuid primary key default gen_random_uuid(),
  necropsia_id uuid not null references necropsias(id) on delete cascade,
  organo_id uuid references organos(id),
  catalogo_hallazgo_id uuid references catalogo_hallazgos(id),
  severidad int check (severidad between 1 and 5), comentario text
);
create table if not exists fotografias (
  id uuid primary key default gen_random_uuid(),
  necropsia_id uuid not null references necropsias(id) on delete cascade,
  hallazgo_id uuid references hallazgos(id) on delete set null,
  url text not null, descripcion text, fecha_alta timestamptz not null default now()
);
create table if not exists diagnosticos (
  id uuid primary key default gen_random_uuid(),
  necropsia_id uuid not null references necropsias(id) on delete cascade,
  diagnostico_preliminar text, diagnostico_final text, recomendaciones text,
  fecha_alta timestamptz not null default now()
);

-- Columnas nuevas: compania_id en TODAS las tablas (aislamiento simple y rápido)
alter table granjas     add column if not exists compania_id uuid references companias(id);
alter table casetas     add column if not exists compania_id uuid references companias(id);
alter table hallazgos   add column if not exists compania_id uuid references companias(id);
alter table fotografias add column if not exists compania_id uuid references companias(id);
alter table diagnosticos add column if not exists compania_id uuid references companias(id);

-- Guía de evaluación por órgano
alter table organos add column if not exists guia_normal text;
alter table organos add column if not exists guia_evaluar text;
alter table organos add column if not exists guia_capturar text;
create unique index if not exists organos_nombre_uk on organos(nombre);
create unique index if not exists cat_hallazgos_uk on catalogo_hallazgos(organo_id, nombre);

-- Rellenar compania_id en datos que ya existieran
update granjas g set compania_id = c.compania_id from complejos c where g.complejo_id = c.id and g.compania_id is null;
update casetas s set compania_id = g.compania_id from granjas g where s.granja_id = g.id and s.compania_id is null;
update lotes l set compania_id = s.compania_id from casetas s where l.caseta_id = s.id and l.compania_id is null;
update necropsias n set compania_id = l.compania_id from lotes l where n.lote_id = l.id and n.compania_id is null;
update hallazgos h set compania_id = n.compania_id from necropsias n where h.necropsia_id = n.id and h.compania_id is null;
update fotografias h set compania_id = n.compania_id from necropsias n where h.necropsia_id = n.id and h.compania_id is null;
update diagnosticos h set compania_id = n.compania_id from necropsias n where h.necropsia_id = n.id and h.compania_id is null;

-- La empresa del registro SIEMPRE se deriva del registro padre (nadie puede "elegir" otra empresa)
create or replace function fijar_compania() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if    tg_table_name = 'granjas'  then select compania_id into new.compania_id from complejos where id = new.complejo_id;
  elsif tg_table_name = 'casetas'  then select compania_id into new.compania_id from granjas   where id = new.granja_id;
  elsif tg_table_name = 'lotes'    then select compania_id into new.compania_id from casetas   where id = new.caseta_id;
  elsif tg_table_name = 'necropsias' then select compania_id into new.compania_id from lotes   where id = new.lote_id;
  else select compania_id into new.compania_id from necropsias where id = new.necropsia_id;
  end if;
  return new;
end $$;

do $$ declare t text; begin
  foreach t in array array['granjas','casetas','lotes','necropsias','hallazgos','fotografias','diagnosticos'] loop
    execute format('drop trigger if exists trg_compania on %I', t);
    execute format('create trigger trg_compania before insert or update on %I for each row execute function fijar_compania()', t);
    execute format('create index if not exists %I on %I(compania_id)', t || '_compania_idx', t);
  end loop;
end $$;
