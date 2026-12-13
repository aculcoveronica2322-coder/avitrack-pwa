-- ============================================================
-- AviTrack · 03 ALTAS (empresas y usuarios) — se ejecutan desde el SQL Editor
-- ============================================================
create or replace function alta_perfil(p_correo text, p_nombre text, p_rol text, p_compania uuid)
returns uuid language plpgsql as $$
declare uid uuid; pid uuid;
begin
  select id into uid from auth.users where lower(email) = lower(p_correo);
  if uid is null then
    raise exception 'Primero crea el usuario en Authentication > Users: %', p_correo;
  end if;
  insert into perfiles (auth_user_id, compania_id, nombre, correo, rol)
  values (uid, p_compania, p_nombre, p_correo, p_rol)
  on conflict (auth_user_id) do update
    set compania_id = excluded.compania_id, nombre = excluded.nombre, correo = excluded.correo, rol = excluded.rol
  returning id into pid;
  return pid;
end $$;
revoke execute on function alta_perfil(text, text, text, uuid) from public, anon, authenticated;

-- ---------- PASO A PASO ----------
-- 1) TU PERFIL (superadmin, sin empresa):
--    Authentication > Users > Add user (marca "Auto Confirm User") con tu correo.
--    select alta_perfil('TU_CORREO', 'Verónica', 'superadmin', null);
--
-- 2) NUEVA EMPRESA (el id se genera solo):
--    insert into companias (nombre) values ('Avícola Demo') returning id;
--
-- 3) USUARIO DE ESA EMPRESA: créalo en Authentication > Users y luego:
--    select alta_perfil('correo@empresa.com', 'Nombre', 'admin', 'ID_DE_LA_EMPRESA');
--    (roles: admin, veterinario, supervisor, direccion)
--
-- 4) ESTRUCTURA (con tu sesión de superadmin en la app, o aquí):
--    insert into complejos (compania_id, nombre) values ('ID_EMPRESA', 'Complejo 1') returning id;
--    insert into granjas (complejo_id, nombre) values ('ID_COMPLEJO', 'Granja 1') returning id;
--    insert into casetas (granja_id, nombre, capacidad) values ('ID_GRANJA', 'Caseta 1', 20000) returning id;
--    insert into lotes (caseta_id, codigo_lote, edad_dias) values ('ID_CASETA', 'L-001', 21);
