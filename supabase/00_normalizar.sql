-- ============================================================
-- AviTrack · 00 NORMALIZAR (ejecutar PRIMERO, una sola vez)
-- Tu base tiene nombres con ñ/acentos o con typos que no coinciden con tu ERD:
--   tabla compañias -> companias        columna compañia_id -> compania_id
--   ubicación -> ubicacion              severiedad -> severidad     Estatus -> estatus
-- Solo se renombran objetos; los datos NO se tocan.
-- ============================================================

-- (por si un intento anterior del script 01 creó una tabla "companias" vacía)
do $$ declare n bigint; begin
  if to_regclass('public.companias') is not null
     and exists (select 1 from pg_tables where schemaname='public' and tablename like 'compa%ias' and tablename <> 'companias') then
    execute 'select count(*) from public.companias' into n;
    if n = 0 then drop table public.companias cascade; end if;
  end if;
end $$;

-- Tabla
do $$ declare r record; begin
  for r in select tablename from pg_tables
           where schemaname='public' and tablename like 'compa%ias' and tablename <> 'companias' loop
    execute format('alter table public.%I rename to companias', r.tablename);
  end loop;
end $$;

-- Columnas
do $$ declare r record; begin
  for r in
    select table_name, column_name,
      case when column_name like 'compa%ia_id' then 'compania_id'
           when column_name like 'ubicaci%'    then 'ubicacion'
           when column_name = 'severiedad'     then 'severidad'
           else 'estatus' end as nuevo
    from information_schema.columns
    where table_schema = 'public'
      and ((column_name like 'compa%ia_id' and column_name <> 'compania_id')
        or (column_name like 'ubicaci%' and column_name <> 'ubicacion')
        or column_name = 'severiedad'
        or (lower(column_name) = 'estatus' and column_name <> 'estatus'))
  loop
    execute format('alter table public.%I rename column %I to %I', r.table_name, r.column_name, r.nuevo);
  end loop;
end $$;

-- Que perfiles.estatus no estorbe al dar de alta usuarios
alter table perfiles alter column estatus set default 'activo';
alter table perfiles alter column estatus drop not null;

-- REVISIÓN 1: debe devolver 0 filas
select table_name, column_name from information_schema.columns
where table_schema = 'public' and column_name !~ '^[a-z0-9_]+$'
union all
select tablename, '(tabla)' from pg_tables where schemaname = 'public' and tablename !~ '^[a-z0-9_]+$';

-- REVISIÓN 2 (informativa): roles que ya existen en perfiles
-- select id, correo, rol from perfiles;
