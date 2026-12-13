-- ============================================================================
-- Mercaboot · versión 2 · productos en borrador
-- Autor: José David Pérez Miguel
--
-- La idea: el comerciante arma un producto que todavía no está listo (sin foto, sin precio, sin saber si lo va a vender) y
-- NO quiere que sus clientes lo vean a medias. Lo guarda como «borrador» y lo publica cuando quiera.
--
-- Lo que hace:
--   1) productos.borrador (por omisión «false»): los productos que ya existen quedan publicados, nada cambia para nadie.
--   2) Regla de lectura: un borrador SOLO lo ve el dueño del negocio. A cualquier otra persona la base de datos no se lo
--      entrega (ni en las consultas ni en los avisos en vivo): no basta con esconderlo en la pantalla.
--   3) Un borrador no se puede pedir: aunque alguien conozca su identificador, no puede entrar a un pedido (ni como producto
--      ni como «cámbialo por…»).
--   4) Un producto ya publicado no vuelve a ser borrador (quien lo tenía en el carrito o en un pedido no lo vería cambiar
--      a medias). Para ocultarlo un rato se marca «Agotado».
--
-- Solo AGREGA: no borra datos ni quita nada. Las apps anteriores (que no conocen los borradores) siguen funcionando: ven los
-- productos publicados igual que antes. Se puede correr varias veces sin problema.
-- ============================================================================

-- ───────────────────────────── 1. LA COLUMNA ─────────────────────────

alter table public.productos add column if not exists borrador boolean not null default false;

-- El dueño la pone al agregar un producto y la cambia al publicarlo (los permisos de la tabla son por columna).
grant insert (borrador) on public.productos to authenticated;
grant update (borrador) on public.productos to authenticated;

-- ───────────────────────────── 2. SOLO EL DUEÑO VE SUS BORRADORES ────

-- Una regla «restrictiva» se suma a la que ya había («todos ven los productos»): ahora un producto lo ve cualquiera
-- SI no es borrador, o si el negocio es suyo. Así no hace falta quitar ni cambiar la regla anterior.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'productos' and policyname = 'productos_sin_borradores'
  ) then
    create policy productos_sin_borradores on public.productos
      as restrictive for select to authenticated
      using (
        not borrador
        or exists (select 1 from public.negocios n where n.id = negocio_id and n.dueno_id = (select auth.uid()))
      );
  end if;
end $$;

-- ───────────────────────────── 3. UN BORRADOR NO SE PIDE ─────────────

-- El pedido lo arma una función que lee los productos con todos los permisos, así que la regla anterior no la alcanza:
-- el candado va en las líneas del pedido (cubre apartar, repetir un pedido y «cámbialo por otro»).
create or replace function public.mercaboot_sin_borradores_en_pedidos() returns trigger
language plpgsql set search_path = public as $$
begin
  if exists (
    select 1 from public.productos p
    where p.borrador and p.id in (new.producto_id, new.propuesta_producto_id)
  ) then
    raise exception 'Ese producto todavía no está publicado.';
  end if;
  return new;
end $$;

create or replace trigger mercaboot_pedido_sin_borradores
  before insert or update of producto_id, propuesta_producto_id on public.detalle_pedido
  for each row execute function public.mercaboot_sin_borradores_en_pedidos();

-- ───────────────────────────── 4. PUBLICAR ES DE UNA SOLA VÍA ────────

create or replace function public.mercaboot_borrador_solo_publica() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.borrador = false and new.borrador = true then
    raise exception 'Un producto ya publicado no vuelve a ser borrador. Márcalo como «Agotado» si quieres ocultarlo un rato.';
  end if;
  return new;
end $$;

create or replace trigger mercaboot_borrador_solo_publica
  before update of borrador on public.productos
  for each row execute function public.mercaboot_borrador_solo_publica();

notify pgrst, 'reload schema';
