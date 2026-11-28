-- Roles de los dos usuarios.
-- 1) En Supabase > Authentication > Users > "Add user", cree las dos cuentas
--    (marque "Auto Confirm User"). Las contraseñas las elige usted; no van en este archivo.
-- 2) Si usa otros correos, cámbielos abajo y ejecute este script en el SQL Editor.
update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}') || '{"role":"admin"}'
where email = 'admin@elvalle.test';

update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}') || '{"role":"cocinero"}'
where email = 'cocina@elvalle.test';

select email, raw_app_meta_data ->> 'role' as rol from auth.users order by email;
