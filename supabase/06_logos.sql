-- ============================================================
-- AviTrack · 06 LOGO POR EMPRESA
-- Ejecutar completo en SQL Editor (seguro repetirlo).
-- ============================================================
alter table companias add column if not exists logo_path text;

-- Bucket privado "logos": primera carpeta = id de la empresa
insert into storage.buckets (id, name, public) values ('logos', 'logos', false) on conflict (id) do nothing;
drop policy if exists logos_ver on storage.objects;
drop policy if exists logos_admin on storage.objects;
create policy logos_ver on storage.objects for select
  using (bucket_id = 'logos' and (es_superadmin() or (storage.foldername(name))[1] = mi_compania()::text));
create policy logos_admin on storage.objects for all
  using (bucket_id = 'logos' and (es_superadmin() or (mi_rol() = 'admin' and (storage.foldername(name))[1] = mi_compania()::text)))
  with check (bucket_id = 'logos' and (es_superadmin() or (mi_rol() = 'admin' and (storage.foldername(name))[1] = mi_compania()::text)));

-- Solo el superadmin o el admin de la propia empresa pueden cambiar el logo (y nada más de la empresa)
create or replace function fijar_logo(p_compania uuid, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (es_superadmin() or (mi_rol() = 'admin' and p_compania = mi_compania())) then
    raise exception 'Sin permiso para cambiar el logo de esta empresa';
  end if;
  update companias set logo_path = p_path where id = p_compania;
end $$;
revoke all on function fijar_logo(uuid, text) from public;
grant execute on function fijar_logo(uuid, text) to authenticated;
