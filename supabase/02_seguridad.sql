-- ============================================================
-- AviTrack · 02 SEGURIDAD (RLS por empresa y por rol)
-- Roles: superadmin (tú), admin, veterinario, supervisor, direccion
-- ============================================================
create or replace function es_superadmin() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from perfiles where auth_user_id = auth.uid() and rol = 'superadmin') $$;
create or replace function mi_compania() returns uuid language sql stable security definer set search_path = public as
$$ select compania_id from perfiles where auth_user_id = auth.uid() $$;
create or replace function mi_rol() returns text language sql stable security definer set search_path = public as
$$ select rol from perfiles where auth_user_id = auth.uid() $$;

-- Limpia políticas anteriores del esquema public
do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on %I', r.policyname, r.tablename);
  end loop;
end $$;

do $$ declare t text; begin
  foreach t in array array['companias','perfiles','complejos','granjas','casetas','lotes','necropsias',
                           'organos','catalogo_hallazgos','hallazgos','fotografias','diagnosticos'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Empresas: cada quien ve la suya; solo superadmin crea/edita
create policy companias_ver on companias for select using (es_superadmin() or id = mi_compania());
create policy companias_admin on companias for all using (es_superadmin()) with check (es_superadmin());

-- Perfiles: ves el tuyo; el admin ve y gestiona los de su empresa (sin crear superadmins)
create policy perfiles_ver on perfiles for select using (
  es_superadmin() or auth_user_id = auth.uid() or (compania_id = mi_compania() and mi_rol() = 'admin'));
create policy perfiles_gestion on perfiles for all
  using (es_superadmin() or (compania_id = mi_compania() and mi_rol() = 'admin' and rol <> 'superadmin'))
  with check (es_superadmin() or (compania_id = mi_compania() and mi_rol() = 'admin' and rol <> 'superadmin'));

-- Catálogos globales: todos los usuarios leen, solo superadmin edita
create policy organos_ver on organos for select using (auth.role() = 'authenticated');
create policy organos_admin on organos for all using (es_superadmin()) with check (es_superadmin());
create policy cat_ver on catalogo_hallazgos for select using (auth.role() = 'authenticated');
create policy cat_admin on catalogo_hallazgos for all using (es_superadmin()) with check (es_superadmin());

-- Estructura (complejos/granjas/casetas): todos de la empresa leen; solo admin escribe
-- Lotes: admin y supervisor escriben
-- Necropsias y detalle: admin, veterinario y supervisor escriben; dirección solo lee
do $$
declare t text; escribe text;
begin
  foreach t in array array['complejos','granjas','casetas','lotes','necropsias','hallazgos','fotografias','diagnosticos'] loop
    escribe := case t
      when 'lotes' then $q$('admin','supervisor')$q$
      when 'complejos' then $q$('admin')$q$ when 'granjas' then $q$('admin')$q$ when 'casetas' then $q$('admin')$q$
      else $q$('admin','veterinario','supervisor')$q$ end;
    execute format('create policy %I on %I for select using (es_superadmin() or compania_id = mi_compania())', t||'_ver', t);
    execute format('create policy %I on %I for all using (es_superadmin() or (compania_id = mi_compania() and mi_rol() in %s)) with check (es_superadmin() or (compania_id = mi_compania() and mi_rol() in %s))', t||'_escribe', t, escribe, escribe);
  end loop;
end $$;
-- complejos y necropsias no se rellenan por trigger en complejos: compania_id de complejos la manda el admin/superadmin

-- Storage: bucket privado "evidencias"; primera carpeta = id de la empresa
insert into storage.buckets (id, name, public) values ('evidencias', 'evidencias', false) on conflict (id) do nothing;
drop policy if exists evidencias_rw on storage.objects;
create policy evidencias_rw on storage.objects for all
  using (bucket_id = 'evidencias' and (es_superadmin() or (storage.foldername(name))[1] = mi_compania()::text))
  with check (bucket_id = 'evidencias' and (es_superadmin() or (storage.foldername(name))[1] = mi_compania()::text));
