-- Mercaboot · versión 2 · Entrar con Google
-- Autor: José David Pérez Miguel
--
-- Cuando alguien crea su cuenta con Google, Google no manda «nombre» sino «full_name» (o «name»). Esta parte hace que el perfil
-- se cree con el nombre de su cuenta de Google en lugar de la primera parte de su correo.
-- Solo reemplaza la función (el disparador mercaboot_nueva_cuenta ya la usa), no borra nada y se puede correr varias veces.

create or replace function public.nueva_cuenta() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_nombre text := nullif(btrim(coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'nombre'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    ''
  )), '');
  v_tel text := regexp_replace(coalesce(new.raw_user_meta_data ->> 'telefono', ''), '[^0-9]', '', 'g');
begin
  if char_length(v_tel) <> 10 then v_tel := ''; end if;
  insert into public.perfiles (id, nombre, correo, telefono)
  values (new.id, left(coalesce(v_nombre, split_part(coalesce(new.email, 'cliente'), '@', 1)), 120), lower(coalesce(new.email, '')), v_tel)
  on conflict (id) do nothing;
  return new;
end $$;

notify pgrst, 'reload schema';
