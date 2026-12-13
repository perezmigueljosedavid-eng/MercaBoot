-- ============================================================================
-- Mercaboot · versión 2 · pedido por producto, con permiso del cliente
-- Autor: José David Pérez Miguel
--
-- El problema: el cliente aparta algo que la app decía «Hay», pero en la tienda ya se acabó, y el negocio tarda en darse
-- cuenta. Hasta ahora el negocio solo podía aceptar o rechazar TODO el pedido, y el cliente no decidía nada.
--
-- Lo que hace (igual que las tiendas grandes: avisan, el cliente decide y solo paga lo que sí recibe):
--   1) El cliente elige UNA vez qué hacer si falta algo (pedidos.si_falta): avísame · algo parecido · quitarlo · cancelar todo.
--   2) El negocio revisa el pedido producto por producto (pedido_proponer_cambios): «ya no hay», «solo hay N» o «cámbialo por…».
--      Lo que se acaba se marca «Agotado» para que nadie más lo pida, y se avisa cuántos pedidos más lo llevan.
--   3) Si el cliente ya había dicho qué hacer, el cambio se aplica solo; si no, le llega el aviso y decide
--      (pedido_responder_cambios): aceptar los cambios · seguir solo con lo que sí hay · cancelar.
--      Tiene 30 minutos; si no responde, el pedido se cancela y NO cuenta como ausencia.
--   4) Los totales los recalcula la base de datos con el descuento de cliente frecuente que ya tenía. El cliente solo paga
--      lo que sí recibe. Si ya había un link de pago por otro total, se quita (ya no sirve).
--
-- Solo AGREGA: no borra datos ni cambia lo que ya funcionaba. Las apps anteriores siguen pudiendo apartar pedidos.
-- Se puede correr varias veces sin problema.
-- ============================================================================

-- ───────────────────────────── 1. COLUMNAS NUEVAS ─────────────────────────────

-- En el pedido:
--   si_falta     lo que el cliente pidió que se haga si algo no está (se elige al apartar)
--   revision     'espera_cliente' mientras el negocio le mandó cambios y falta que el cliente responda
--   revisiones   cuántas veces el negocio ha mandado cambios (máximo 3)
--   total_antes  el total con el que se apartó, si luego cambió
--   cambios      lo que ya se cambió (para mostrarlo a los dos y como historial)
alter table public.pedidos
  add column if not exists si_falta text not null default 'avisame',
  add column if not exists revision text not null default 'ninguna',
  add column if not exists revisiones integer not null default 0,
  add column if not exists total_antes numeric(10, 2),
  add column if not exists cambios jsonb not null default '[]'::jsonb;

-- En cada línea: lo que el negocio propone para ese producto mientras el cliente decide.
--   propuesta = 'sin_existencia'  → ya no hay (la línea se quita)
--             = 'parcial'         → solo hay propuesta_cantidad
--             = 'cambio'          → se cambia por otro producto del negocio (propuesta_*)
alter table public.detalle_pedido
  add column if not exists propuesta text,
  add column if not exists propuesta_cantidad numeric(10, 2),
  add column if not exists propuesta_producto_id uuid references public.productos (id) on delete set null,
  add column if not exists propuesta_nombre text,
  add column if not exists propuesta_unidad text,
  add column if not exists propuesta_precio numeric(10, 2);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'pedidos_si_falta_valido') then
    alter table public.pedidos add constraint pedidos_si_falta_valido
      check (si_falta in ('avisame', 'parecido', 'quitar', 'cancelar'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'pedidos_revision_valida') then
    alter table public.pedidos add constraint pedidos_revision_valida check (revision in ('ninguna', 'espera_cliente'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'pedidos_revisiones_tope') then
    alter table public.pedidos add constraint pedidos_revisiones_tope check (revisiones between 0 and 3);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'pedidos_total_antes_valido') then
    alter table public.pedidos add constraint pedidos_total_antes_valido check (total_antes is null or total_antes >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'pedidos_cambios_lista') then
    alter table public.pedidos add constraint pedidos_cambios_lista
      check (jsonb_typeof(cambios) = 'array' and jsonb_array_length(cambios) <= 100);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'detalle_propuesta_coherente') then
    alter table public.detalle_pedido add constraint detalle_propuesta_coherente check (
      (propuesta is null and propuesta_cantidad is null and propuesta_producto_id is null
         and propuesta_nombre is null and propuesta_unidad is null and propuesta_precio is null)
      or (propuesta = 'sin_existencia' and propuesta_cantidad is null and propuesta_producto_id is null
         and propuesta_nombre is null and propuesta_unidad is null and propuesta_precio is null)
      or (propuesta = 'parcial' and propuesta_cantidad is not null and propuesta_producto_id is null
         and propuesta_nombre is null and propuesta_unidad is null and propuesta_precio is null)
      or (propuesta = 'cambio' and propuesta_cantidad is not null and propuesta_nombre is not null
         and propuesta_unidad is not null and propuesta_precio is not null)
    );
  end if;
end $$;

-- ───────────────────────────── 2. GUARDA DE ESTADO ─────────────────────────────

-- Mientras el cliente decide los cambios, el pedido no puede avanzar ni cambiar de pago. Cualquier final (cancelado,
-- vencido, completado…) cierra la revisión.
create or replace function public.pedido_guarda_revision() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.revision = 'espera_cliente' and new.revision = 'espera_cliente' then
    if new.estado is distinct from old.estado and new.estado in ('aceptado', 'listo', 'completado') then
      raise exception 'Primero tiene que responder el cliente a los cambios del pedido.';
    end if;
    if new.pago_estado is distinct from old.pago_estado then
      raise exception 'Primero hay que resolver los cambios del pedido; después se paga.';
    end if;
  end if;
  if new.estado not in ('pendiente', 'aceptado') then new.revision := 'ninguna'; end if;
  return new;
end $$;

drop trigger if exists mercaboot_guarda_revision on public.pedidos;
create trigger mercaboot_guarda_revision before update on public.pedidos
  for each row execute function public.pedido_guarda_revision();

-- ───────────────────────────── 3. TEXTOS Y CÁLCULOS DE APOYO ─────────────────────────────

-- Lo que el negocio propone en un pedido, como una lista de cambios (la misma forma que se guarda en pedidos.cambios).
-- p_modo = 'todo' cuenta los cambios por otro producto; cualquier otro valor los trata como «ya no hay».
create or replace function public._cambios_de_propuesta(p_pedido uuid, p_modo text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(
    case
      when d.propuesta = 'parcial' then jsonb_build_object('tipo', 'parcial', 'nombre', d.nombre, 'unidad', d.unidad,
        'antes', d.cantidad, 'despues', d.propuesta_cantidad)
      when d.propuesta = 'cambio' and p_modo = 'todo' then jsonb_build_object('tipo', 'cambio', 'nombre', d.nombre,
        'unidad', d.unidad, 'antes', d.cantidad, 'por_nombre', d.propuesta_nombre, 'por_unidad', d.propuesta_unidad,
        'por_cantidad', d.propuesta_cantidad, 'por_precio', d.propuesta_precio)
      else jsonb_build_object('tipo', 'sin_existencia', 'nombre', d.nombre, 'unidad', d.unidad, 'antes', d.cantidad)
    end order by d.nombre), '[]'::jsonb)
  from public.detalle_pedido d
  where d.pedido_id = p_pedido and d.propuesta is not null
$$;

-- Esa lista de cambios, escrita en renglones para el chat.
create or replace function public._resumen_cambios(p_cambios jsonb) returns text
language sql stable set search_path = public as $$
  select coalesce(string_agg(
    case x ->> 'tipo'
      when 'parcial' then '• ' || (x ->> 'nombre') || ': solo hay ' || trim_scale((x ->> 'despues')::numeric)::text
        || ' (pediste ' || trim_scale((x ->> 'antes')::numeric)::text || ')'
      when 'cambio' then '• ' || (x ->> 'nombre') || ' → ' || (x ->> 'por_nombre') || ' ('
        || trim_scale((x ->> 'por_cantidad')::numeric)::text || ' ' || (x ->> 'por_unidad') || ' a '
        || public._dinero((x ->> 'por_precio')::numeric) || ')'
      else '• ' || (x ->> 'nombre') || ': ya no hay'
    end, E'\n'), '')
  from jsonb_array_elements(coalesce(p_cambios, '[]'::jsonb)) x
$$;

-- Aplica las propuestas de un pedido: quita lo que ya no hay, baja cantidades, cambia productos, recalcula el total
-- (con el mismo descuento de cliente frecuente) y deja el pedido aceptado. Si no queda nada, lo cancela.
--   p_modo = 'todo'  → también se hacen los cambios por otro producto
--   p_modo = otro    → los cambios por otro producto se rechazan (ese producto simplemente se quita)
-- Un producto de cambio que se agotó mientras tanto tampoco se pone. Escribe el aviso en el chat a nombre de p_autor.
create or replace function public._aplicar_cambios(p_pedido uuid, p_modo text, p_autor uuid, p_encabezado text)
returns public.pedidos
language plpgsql security definer set search_path = public as $$
declare
  v_o public.pedidos%rowtype;
  v_neg public.negocios%rowtype;
  d public.detalle_pedido%rowtype;
  v_prod public.productos%rowtype;
  v_hist jsonb := '[]'::jsonb;
  v_ids uuid[] := '{}';
  v_quedan integer;
  v_sub numeric(10, 2);
  v_desc numeric(10, 2);
  v_total numeric(10, 2);
  v_antes numeric(10, 2);
  v_texto text;
  v_link boolean := false;
begin
  select * into v_o from public.pedidos where id = p_pedido for update;
  select * into v_neg from public.negocios where id = v_o.negocio_id;
  v_antes := v_o.total;

  for d in select * from public.detalle_pedido where pedido_id = p_pedido and propuesta is not null order by nombre loop
    if d.producto_id is not null then v_ids := v_ids || d.producto_id; end if;
    if d.propuesta = 'parcial' then
      v_hist := v_hist || jsonb_build_object('tipo', 'parcial', 'nombre', d.nombre, 'unidad', d.unidad,
        'antes', d.cantidad, 'despues', d.propuesta_cantidad);
      update public.detalle_pedido set cantidad = d.propuesta_cantidad, propuesta = null, propuesta_cantidad = null
      where id = d.id;
    elsif d.propuesta = 'cambio' and p_modo = 'todo' then
      select * into v_prod from public.productos where id = d.propuesta_producto_id and negocio_id = v_o.negocio_id;
      if found and v_prod.disponible and v_prod.precio is not null
         and (v_prod.cantidad is null or v_prod.cantidad - v_prod.apartado >= d.propuesta_cantidad) then
        v_hist := v_hist || jsonb_build_object('tipo', 'cambio', 'nombre', d.nombre, 'unidad', d.unidad,
          'antes', d.cantidad, 'por_nombre', d.propuesta_nombre, 'por_unidad', d.propuesta_unidad,
          'por_cantidad', d.propuesta_cantidad, 'por_precio', d.propuesta_precio);
        v_ids := v_ids || v_prod.id;
        update public.detalle_pedido
        set producto_id = d.propuesta_producto_id, nombre = d.propuesta_nombre, unidad = d.propuesta_unidad,
            precio = d.propuesta_precio, cantidad = d.propuesta_cantidad, propuesta = null, propuesta_cantidad = null,
            propuesta_producto_id = null, propuesta_nombre = null, propuesta_unidad = null, propuesta_precio = null
        where id = d.id;
      else
        -- El producto del cambio ya no está disponible: se queda sin ese producto.
        v_hist := v_hist || jsonb_build_object('tipo', 'sin_existencia', 'nombre', d.nombre, 'unidad', d.unidad,
          'antes', d.cantidad);
        delete from public.detalle_pedido where id = d.id;
      end if;
    else
      v_hist := v_hist || jsonb_build_object('tipo', 'sin_existencia', 'nombre', d.nombre, 'unidad', d.unidad,
        'antes', d.cantidad);
      delete from public.detalle_pedido where id = d.id;
    end if;
  end loop;

  select count(*), coalesce(sum(importe), 0) into v_quedan, v_sub from public.detalle_pedido where pedido_id = p_pedido;
  v_desc := round(v_sub * v_o.descuento_pct / 100.0, 2);
  v_total := v_sub - v_desc;

  if v_quedan = 0 then
    update public.pedidos
    set estado = 'cancelado', motivo = 'Ya no quedó ningún producto del pedido.', revision = 'ninguna', vence_en = null,
        total_antes = coalesce(total_antes, v_antes), cambios = cambios || v_hist, actualizado = now()
    where id = p_pedido;
    v_texto := p_encabezado || E'\n' || public._resumen_cambios(v_hist)
      || E'\nEl pedido se canceló porque ya no quedó ningún producto.'
      || case when v_o.pago_estado <> 'por_pagar' then ' Como ya había un pago, pónganse de acuerdo aquí para devolverlo.' else '' end;
  else
    -- Si el negocio ya había creado un link de pago por el total anterior, ya no sirve.
    if v_total is distinct from v_antes then
      delete from public.pedido_links where pedido_id = p_pedido;
      v_link := found;
    end if;
    update public.pedidos
    set items = v_quedan, subtotal = v_sub, descuento = v_desc, total = v_total,
        total_antes = coalesce(total_antes, v_antes), cambios = cambios || v_hist,
        revision = 'ninguna', estado = 'aceptado', aceptado_en = coalesce(aceptado_en, now()),
        vence_en = case when entrega = 'recoger' and pago_estado = 'por_pagar'
                        then now() + make_interval(mins => v_neg.apartado_minutos) else null end,
        actualizado = now()
    where id = p_pedido;
    v_texto := p_encabezado || E'\n' || public._resumen_cambios(v_hist)
      || E'\nTotal: ' || public._dinero(v_total)
      || case when v_total <> v_antes then ' (antes ' || public._dinero(v_antes) || ')' else '' end || '.'
      || case when v_link then ' El link de pago anterior ya no sirve: el negocio te manda uno nuevo si lo necesitas.' else '' end
      || case when v_o.pago_estado <> 'por_pagar' and v_total < v_antes
              then ' Como ya habías pagado, el negocio te devuelve ' || public._dinero(v_antes - v_total) || '.' else '' end
      || case when v_o.estado = 'pendiente' then ' El pedido ya está aceptado.' else '' end;
  end if;

  perform public._recalcular_apartado(v_ids);
  perform public._aviso_chat(v_o.negocio_id, v_o.cliente_id, p_autor, v_texto, 'aviso', p_pedido);
  select * into v_o from public.pedidos where id = p_pedido;
  return v_o;
end $$;

-- ───────────────────────────── 4. EL NEGOCIO REVISA EL PEDIDO PRODUCTO POR PRODUCTO ─────────────────────────────

-- p_cambios = [{"linea": "…", "tipo": "sin_existencia"},
--              {"linea": "…", "tipo": "parcial", "cantidad": 2},
--              {"linea": "…", "tipo": "cambio", "producto_id": "…", "cantidad": 1}, …]
-- Solo se mandan las líneas que cambian; las demás quedan como están. Devuelve
--   {"resultado": "esperando_cliente" | "aplicado" | "cancelado", "otros_pedidos": N, "marcados": N, "pedido": {…}}
-- (otros_pedidos = cuántos pedidos más llevan algo que se acabó; marcados = cuántos productos se pusieron en «Agotado»).
create or replace function public.pedido_proponer_cambios(p_pedido uuid, p_cambios jsonb, p_marcar_agotado boolean default true)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_o public.pedidos%rowtype;
  v_neg public.negocios%rowtype;
  e jsonb;
  v_linea public.detalle_pedido%rowtype;
  v_prod public.productos%rowtype;
  v_tipo text;
  v_cant numeric;
  v_importe numeric(10, 2);
  v_lineas uuid[] := '{}';
  v_sustitutos uuid[] := '{}';
  v_solo_quitar boolean := true;
  v_solo_baratos boolean := true;
  v_sub numeric(10, 2);
  v_total numeric(10, 2);
  v_quedan integer;
  v_otros integer := 0;
  v_marcados integer := 0;
  v_resumen text;
  v_resultado text;
begin
  if v_uid is null then raise exception 'Inicia sesión para continuar.'; end if;
  perform public._limite('proponer_cambios', 60, 3600);
  perform public.vencer_pedidos();
  select * into v_o from public.pedidos where id = p_pedido for update;
  if not found then raise exception 'No encontramos ese pedido.'; end if;
  select * into v_neg from public.negocios where id = v_o.negocio_id;
  if v_neg.dueno_id is distinct from v_uid then raise exception 'No encontramos ese pedido.'; end if;
  if v_o.estado not in ('pendiente', 'aceptado') then
    raise exception 'Solo puedes cambiar los productos de un pedido que espera respuesta o que ya aceptaste (todavía no listo).';
  end if;
  if v_o.revision = 'espera_cliente' then
    raise exception 'Ya le mandaste cambios a este cliente. Espera a que responda.';
  end if;
  if v_o.revisiones >= 3 then
    raise exception 'Ya revisaste este pedido 3 veces. Si todavía falta algo, cancélalo o escríbele al cliente.';
  end if;
  if jsonb_typeof(p_cambios) is distinct from 'array' or jsonb_array_length(p_cambios) = 0 then
    raise exception 'Marca qué productos cambian.';
  end if;
  if jsonb_array_length(p_cambios) > 30 then raise exception 'Son demasiados cambios en un solo pedido.'; end if;

  for e in select value from jsonb_array_elements(p_cambios) loop
    if jsonb_typeof(e) <> 'object'
       or coalesce(e ->> 'linea', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Hay un cambio que no entendimos. Vuelve a abrir el pedido.';
    end if;
    v_tipo := e ->> 'tipo';
    if v_tipo is null or v_tipo not in ('sin_existencia', 'parcial', 'cambio') then
      raise exception 'Hay un cambio que no entendimos. Vuelve a abrir el pedido.';
    end if;
    select * into v_linea from public.detalle_pedido where id = (e ->> 'linea')::uuid and pedido_id = p_pedido for update;
    if not found then raise exception 'Uno de los productos ya no está en el pedido. Vuelve a abrirlo.'; end if;
    if v_linea.id = any (v_lineas) then raise exception 'Un producto está repetido en los cambios.'; end if;
    v_lineas := v_lineas || v_linea.id;

    if v_tipo = 'sin_existencia' then
      update public.detalle_pedido set propuesta = 'sin_existencia' where id = v_linea.id;
      v_solo_baratos := false;

    elsif v_tipo = 'parcial' then
      if coalesce(e ->> 'cantidad', '') !~ '^[0-9]{1,5}(\.[0-9]{1,2})?$' then
        raise exception 'La cantidad de «%» no es válida.', v_linea.nombre;
      end if;
      v_cant := (e ->> 'cantidad')::numeric;
      if v_cant <= 0 or v_cant >= v_linea.cantidad then
        raise exception 'De «%» tiene que quedar menos de lo que pidió (%) y más de 0.', v_linea.nombre, trim_scale(v_linea.cantidad);
      end if;
      update public.detalle_pedido set propuesta = 'parcial', propuesta_cantidad = v_cant where id = v_linea.id;
      v_solo_baratos := false;

    else
      if coalesce(e ->> 'producto_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'Elige por cuál producto cambias «%».', v_linea.nombre;
      end if;
      select * into v_prod from public.productos where id = (e ->> 'producto_id')::uuid and negocio_id = v_o.negocio_id;
      if not found then raise exception 'Uno de los productos para el cambio ya no está en tu catálogo.'; end if;
      if not v_prod.disponible then raise exception '«%» está agotado: elige otro para el cambio.', v_prod.nombre; end if;
      if v_prod.precio is null then
        raise exception '«%» no tiene precio puesto: ponle precio antes de ofrecerlo.', v_prod.nombre;
      end if;
      if v_prod.id = any (v_sustitutos)
         or exists (select 1 from public.detalle_pedido x where x.pedido_id = p_pedido and x.producto_id = v_prod.id) then
        raise exception '«%» ya está en este pedido: elige otro producto para el cambio.', v_prod.nombre;
      end if;
      v_cant := v_linea.cantidad;
      if nullif(e ->> 'cantidad', '') is not null then
        if (e ->> 'cantidad') !~ '^[0-9]{1,5}(\.[0-9]{1,2})?$' then
          raise exception 'La cantidad de «%» no es válida.', v_prod.nombre;
        end if;
        v_cant := (e ->> 'cantidad')::numeric;
      end if;
      if v_cant <= 0 or v_cant > 100 then
        raise exception 'La cantidad de «%» no es válida (puede ser de 0.01 a 100).', v_prod.nombre;
      end if;
      if v_prod.cantidad is not null and v_prod.cantidad - v_prod.apartado < v_cant then
        raise exception 'De «%» solo quedan % %.', v_prod.nombre, trim_scale(greatest(v_prod.cantidad - v_prod.apartado, 0)), v_prod.unidad;
      end if;
      v_importe := round(v_prod.precio * v_cant, 2);
      v_sustitutos := v_sustitutos || v_prod.id;
      update public.detalle_pedido
      set propuesta = 'cambio', propuesta_cantidad = v_cant, propuesta_producto_id = v_prod.id,
          propuesta_nombre = v_prod.nombre, propuesta_unidad = v_prod.unidad, propuesta_precio = v_prod.precio
      where id = v_linea.id;
      v_solo_quitar := false;
      v_solo_baratos := v_solo_baratos and v_importe <= v_linea.importe;
    end if;
  end loop;

  -- Cómo quedaría el pedido.
  select coalesce(sum(case d.propuesta
                        when 'sin_existencia' then 0
                        when 'parcial' then round(d.precio * d.propuesta_cantidad, 2)
                        when 'cambio' then round(d.propuesta_precio * d.propuesta_cantidad, 2)
                        else d.importe end), 0),
         count(*) filter (where d.propuesta is distinct from 'sin_existencia')
  into v_sub, v_quedan
  from public.detalle_pedido d where d.pedido_id = p_pedido;
  v_total := v_sub - round(v_sub * v_o.descuento_pct / 100.0, 2);
  if v_o.pago_estado <> 'por_pagar' and v_total > v_o.total then
    raise exception 'Este pedido ya tiene un pago registrado: el cambio no puede salir más caro que lo que ya se pagó (%).', public._dinero(v_o.total);
  end if;
  v_resumen := public._resumen_cambios(public._cambios_de_propuesta(p_pedido, 'todo'));

  -- Lo que se acabó se marca «Agotado» para que nadie más lo pida, y se cuenta cuántos pedidos más lo llevan.
  if p_marcar_agotado then
    update public.productos p set disponible = false
    where p.negocio_id = v_o.negocio_id and p.disponible
      and p.id in (select d.producto_id from public.detalle_pedido d
                   where d.pedido_id = p_pedido and d.propuesta = 'sin_existencia' and d.producto_id is not null);
    get diagnostics v_marcados = row_count;
  end if;
  select count(distinct d2.pedido_id) into v_otros
  from public.detalle_pedido d2
  join public.pedidos o2 on o2.id = d2.pedido_id
  where o2.negocio_id = v_o.negocio_id and o2.id <> p_pedido and o2.estado in ('pendiente', 'aceptado')
    and d2.producto_id in (select d.producto_id from public.detalle_pedido d
                           where d.pedido_id = p_pedido and d.propuesta = 'sin_existencia' and d.producto_id is not null);

  if v_quedan = 0 then
    -- No queda nada del pedido: se cancela.
    v_resultado := 'cancelado';
    perform public._aplicar_cambios(p_pedido, 'todo', v_uid,
      format('❌ %s ya no tiene ningún producto de tu pedido %s.', v_neg.nombre, v_o.codigo));

  elsif v_o.si_falta = 'cancelar' then
    -- El cliente pidió cancelar todo si faltaba algo.
    v_resultado := 'cancelado';
    update public.detalle_pedido
    set propuesta = null, propuesta_cantidad = null, propuesta_producto_id = null, propuesta_nombre = null,
        propuesta_unidad = null, propuesta_precio = null
    where pedido_id = p_pedido and propuesta is not null;
    update public.pedidos
    set estado = 'cancelado', motivo = 'Faltó algo del pedido y pediste cancelar todo.', revision = 'ninguna',
        vence_en = null, actualizado = now()
    where id = p_pedido;
    perform public._aviso_chat(v_o.negocio_id, v_o.cliente_id, v_uid,
      format('❌ %s no tiene todo el pedido %s y, como pediste, se canceló.', v_neg.nombre, v_o.codigo)
        || E'\n' || v_resumen
        || case when v_o.pago_estado <> 'por_pagar' then E'\nComo ya había un pago, pónganse de acuerdo aquí para devolverlo.' else '' end,
      'aviso', p_pedido);

  else
    update public.pedidos set revisiones = revisiones + 1 where id = p_pedido;
    if (v_o.si_falta = 'quitar' and v_solo_quitar) or (v_o.si_falta = 'parecido' and v_solo_baratos) then
      -- El cliente ya dijo qué hacer y esto es justo eso (y no sale más caro): se aplica solo.
      v_resultado := 'aplicado';
      perform public._aplicar_cambios(p_pedido, 'todo', v_uid,
        format('🔄 %s ajustó tu pedido %s como pediste (%s):', v_neg.nombre, v_o.codigo,
               case v_o.si_falta when 'quitar' then 'quitar lo que falte' else 'cambiar por algo parecido' end));
    else
      -- El cliente decide. Tiene 30 minutos.
      v_resultado := 'esperando_cliente';
      update public.pedidos
      set revision = 'espera_cliente', vence_en = now() + interval '30 minutes', actualizado = now()
      where id = p_pedido;
      perform public._aviso_chat(v_o.negocio_id, v_o.cliente_id, v_uid,
        format('🔁 %s cambió productos de tu pedido %s:', v_neg.nombre, v_o.codigo) || E'\n' || v_resumen
          || E'\nTotal con los cambios: ' || public._dinero(v_total)
          || case when v_total <> v_o.total then ' (antes ' || public._dinero(v_o.total) || ')' else '' end
          || E'\nAbre el pedido y decide: tienes 30 minutos.',
        'aviso', p_pedido);
    end if;
  end if;

  select * into v_o from public.pedidos where id = p_pedido;
  return jsonb_build_object('resultado', v_resultado, 'otros_pedidos', v_otros, 'marcados', v_marcados, 'pedido', to_jsonb(v_o));
end $$;

-- ───────────────────────────── 5. EL CLIENTE DECIDE ─────────────────────────────

-- p_decision: 'aceptar' (todos los cambios) · 'solo_disponible' (sin los cambios por otro producto) · 'cancelar'.
create or replace function public.pedido_responder_cambios(p_pedido uuid, p_decision text)
returns public.pedidos
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_o public.pedidos%rowtype;
begin
  if v_uid is null then raise exception 'Inicia sesión para continuar.'; end if;
  if p_decision is null or p_decision not in ('aceptar', 'solo_disponible', 'cancelar') then
    raise exception 'Elige qué quieres hacer con los cambios.';
  end if;
  perform public._limite('responder_cambios', 60, 3600);
  perform public.vencer_pedidos();
  select * into v_o from public.pedidos where id = p_pedido for update;
  if not found or v_o.cliente_id <> v_uid then raise exception 'No encontramos ese pedido.'; end if;
  if v_o.revision <> 'espera_cliente' or v_o.estado not in ('pendiente', 'aceptado') then
    raise exception 'Este pedido ya no espera tu respuesta.';
  end if;

  if p_decision = 'cancelar' then
    if v_o.pago_estado <> 'por_pagar' then
      raise exception 'Este pedido ya tiene un pago registrado. Pídele al negocio por el chat que lo cancele y te devuelva tu pago.';
    end if;
    update public.detalle_pedido
    set propuesta = null, propuesta_cantidad = null, propuesta_producto_id = null, propuesta_nombre = null,
        propuesta_unidad = null, propuesta_precio = null
    where pedido_id = p_pedido and propuesta is not null;
    update public.pedidos
    set estado = 'cancelado', motivo = 'Lo canceló el cliente al ver los cambios.', revision = 'ninguna',
        vence_en = null, actualizado = now()
    where id = p_pedido;
    perform public._aviso_chat(v_o.negocio_id, v_o.cliente_id, v_uid,
      format('❌ %s no aceptó los cambios y canceló el pedido %s.', v_o.cliente_nombre, v_o.codigo), 'aviso', p_pedido);
    select * into v_o from public.pedidos where id = p_pedido;
    return v_o;
  end if;

  return public._aplicar_cambios(p_pedido,
    case p_decision when 'aceptar' then 'todo' else 'solo_disponible' end, v_uid,
    case p_decision
      when 'aceptar' then format('✅ %s aceptó los cambios del pedido %s:', v_o.cliente_nombre, v_o.codigo)
      else format('✅ %s siguió solo con lo que sí hay en el pedido %s:', v_o.cliente_nombre, v_o.codigo) end);
end $$;

-- ───────────────────────────── 6. VENCIMIENTOS ─────────────────────────────

-- Igual que antes, y además:
--   · cambios que el cliente no respondió a tiempo → el pedido se cancela (NO cuenta como ausencia: no es un «no llegó»)
create or replace function public.vencer_pedidos() returns integer
language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_n integer := 0;
  v_dueno uuid;
begin
  for r in
    select o.id, o.negocio_id, o.cliente_id, o.codigo
    from public.pedidos o
    where o.revision = 'espera_cliente' and o.vence_en is not null and o.vence_en <= now()
      and o.estado in ('pendiente', 'aceptado')
    order by o.vence_en
    limit 200
    for update skip locked
  loop
    update public.detalle_pedido
    set propuesta = null, propuesta_cantidad = null, propuesta_producto_id = null, propuesta_nombre = null,
        propuesta_unidad = null, propuesta_precio = null
    where pedido_id = r.id and propuesta is not null;
    update public.pedidos
    set estado = 'cancelado', motivo = 'No alcanzaste a responder los cambios del negocio a tiempo.',
        revision = 'ninguna', vence_en = null, actualizado = now()
    where id = r.id;
    select dueno_id into v_dueno from public.negocios where id = r.negocio_id;
    if v_dueno is not null then
      perform public._aviso_chat(
        r.negocio_id, r.cliente_id, v_dueno,
        format('⌛ El pedido %s se canceló: el cliente no alcanzó a responder los cambios a tiempo. Los productos quedaron libres.', r.codigo),
        'aviso', r.id);
    end if;
    v_n := v_n + 1;
  end loop;

  for r in
    select o.id, o.negocio_id, o.cliente_id, o.codigo, o.aceptado_en
    from public.pedidos o
    where o.vence_en is not null and o.vence_en <= now() and o.estado in ('pendiente', 'aceptado', 'listo')
      and o.revision = 'ninguna'
    order by o.vence_en
    limit 200
    for update skip locked
  loop
    update public.pedidos
    set estado = 'vencido',
        motivo = case when r.aceptado_en is null then 'El negocio no alcanzó a responder a tiempo.'
                      else 'Se acabó el tiempo de apartado y no se recogió.' end,
        vence_en = null, actualizado = now()
    where id = r.id;
    select dueno_id into v_dueno from public.negocios where id = r.negocio_id;
    if v_dueno is not null then
      perform public._aviso_chat(
        r.negocio_id, r.cliente_id, v_dueno,
        case when r.aceptado_en is null
             then format('⌛ El pedido %s venció: el negocio no alcanzó a responder a tiempo. Los productos quedaron libres.', r.codigo)
             else format('⌛ El pedido %s venció: se acabó el tiempo de apartado. Los productos quedaron libres.', r.codigo) end,
        'aviso', r.id);
    end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- ───────────────────────────── 7. APARTAR UN PEDIDO: «SI FALTA ALGO» ─────────────────────────────

-- Igual que antes, con un dato más: p_si_falta ('avisame' · 'parecido' · 'quitar' · 'cancelar'). Si una app vieja no lo manda,
-- vale 'avisame'. (Se borra la versión sin ese dato para que no queden dos funciones con el mismo nombre.)
drop function if exists public.crear_pedido(text, jsonb, text, text, text, text);

create or replace function public.crear_pedido(
  p_negocio text, p_items jsonb, p_entrega text default 'recoger', p_direccion text default null,
  p_pago text default 'en_persona', p_nota text default null,
  p_si_falta text default 'avisame'
) returns public.pedidos
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_neg public.negocios%rowtype;
  v_perfil public.perfiles%rowtype;
  v_datos text;
  v_ausencias integer;
  v_en_negocio integer;
  v_en_total integer;
  v_orden record;
  v_prod public.productos%rowtype;
  v_lineas jsonb := '[]'::jsonb;
  v_subtotal numeric(10, 2) := 0;
  v_pct integer := 0;
  v_benef text;
  v_desc numeric(10, 2);
  v_dir text := nullif(btrim(coalesce(p_direccion, '')), '');
  v_nota text := nullif(btrim(coalesce(p_nota, '')), '');
  v_id uuid := gen_random_uuid();
  v_ped public.pedidos%rowtype;
begin
  if v_uid is null then raise exception 'Inicia sesión para hacer un pedido.'; end if;
  select * into v_neg from public.negocios where id = p_negocio;
  if not found then raise exception 'No encontramos ese negocio.'; end if;
  if v_neg.dueno_id is null then
    raise exception 'Este negocio todavía no usa Mercaboot, así que no recibe pedidos por aquí.';
  end if;
  if v_neg.dueno_id = v_uid then raise exception 'No puedes hacer pedidos en tu propio negocio.'; end if;
  if not v_neg.abierto then raise exception '«%» está cerrado por ahora.', v_neg.nombre; end if;
  if not v_neg.acepta_pedidos then
    raise exception '«%» no está recibiendo pedidos por ahora. Escríbele por el chat.', v_neg.nombre;
  end if;

  if p_entrega not in ('recoger', 'domicilio') then raise exception 'Elige cómo quieres recibir tu pedido.'; end if;
  if p_pago not in ('en_persona', 'transferencia') then raise exception 'Elige cómo quieres pagar.'; end if;
  if p_si_falta is null or p_si_falta not in ('avisame', 'parecido', 'quitar', 'cancelar') then
    raise exception 'Elige qué hacemos si falta algún producto.';
  end if;
  if char_length(coalesce(v_nota, '')) > 500 then raise exception 'La nota es muy larga (máximo 500 letras).'; end if;
  if p_entrega = 'domicilio' then
    if not v_neg.a_domicilio then raise exception '«%» no hace entregas a domicilio.', v_neg.nombre; end if;
    if v_dir is null then raise exception 'Escribe la dirección de entrega.'; end if;
    if char_length(v_dir) > 300 then raise exception 'La dirección es muy larga (máximo 300 letras).'; end if;
  else
    v_dir := null;
  end if;
  if p_pago = 'transferencia' then
    if not v_neg.acepta_transferencia then raise exception '«%» no acepta pago por transferencia.', v_neg.nombre; end if;
    select datos_pago into v_datos from public.negocios_privado where negocio_id = p_negocio;
    if nullif(btrim(coalesce(v_datos, '')), '') is null then
      raise exception '«%» todavía no puso sus datos para recibir transferencias. Escríbele por el chat.', v_neg.nombre;
    end if;
  end if;

  -- Primero se liberan los pedidos que ya se pasaron de tiempo (así se cuentan bien los límites y las existencias).
  perform public.vencer_pedidos();

  -- Quien dejó pedidos sin recoger: con 2 ausencias solo puede apartar pagando antes; con 3 se bloquea en este negocio.
  v_ausencias := public._ausencias(p_negocio, v_uid);
  if v_ausencias >= 3 or (v_ausencias >= 2 and not v_neg.acepta_transferencia) then
    raise exception 'Por ahora «%» no te permite apartar pedidos porque no recogiste los últimos. Escríbele por el chat para arreglarlo.', v_neg.nombre;
  end if;
  if v_ausencias >= 2 and p_pago <> 'transferencia' then
    raise exception 'Como no recogiste tus últimos pedidos, en «%» ahora solo puedes apartar pagando por transferencia.', v_neg.nombre;
  end if;

  select count(*) filter (where negocio_id = p_negocio), count(*) into v_en_negocio, v_en_total
  from public.pedidos where cliente_id = v_uid and estado in ('pendiente', 'aceptado', 'listo');
  if v_en_negocio >= 2 then
    raise exception 'Ya tienes 2 pedidos activos en «%». Recoge o cancela uno antes de hacer otro.', v_neg.nombre;
  end if;
  if v_en_total >= 4 then
    raise exception 'Ya tienes 4 pedidos activos. Recoge o cancela alguno antes de hacer otro.';
  end if;

  -- El carrito.
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Tu carrito está vacío.';
  end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'Un pedido puede llevar hasta 30 productos distintos.'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e
    where jsonb_typeof(e) <> 'object'
       or coalesce(e ->> 'producto_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or coalesce(e ->> 'cantidad', '') !~ '^[0-9]{1,5}(\.[0-9]{1,2})?$'
  ) then
    raise exception 'Tu carrito tiene datos que no entendimos. Vuelve a armarlo.';
  end if;

  -- Cada producto se bloquea (en orden, para que dos pedidos a la vez no se traben) y se revisa.
  for v_orden in
    select (e ->> 'producto_id')::uuid as producto_id, sum((e ->> 'cantidad')::numeric) as cantidad
    from jsonb_array_elements(p_items) e
    group by 1
    order by 1
  loop
    select * into v_prod from public.productos where id = v_orden.producto_id and negocio_id = p_negocio for update;
    if not found then
      raise exception 'Uno de los productos de tu carrito ya no está en «%». Revisa tu carrito.', v_neg.nombre;
    end if;
    if v_orden.cantidad <= 0 or v_orden.cantidad > 100 then
      raise exception 'La cantidad de «%» no es válida (puede ser de 0.01 a 100).', v_prod.nombre;
    end if;
    if not v_prod.disponible then raise exception '«%» está agotado.', v_prod.nombre; end if;
    if v_prod.precio is null then
      raise exception '«%» no tiene precio puesto. Pregúntalo por el chat.', v_prod.nombre;
    end if;
    if v_prod.cantidad is not null and v_prod.cantidad - v_prod.apartado < v_orden.cantidad then
      raise exception 'De «%» solo quedan % %. Baja la cantidad en tu carrito.',
        v_prod.nombre, trim_scale(greatest(v_prod.cantidad - v_prod.apartado, 0)), v_prod.unidad;
    end if;
    v_subtotal := v_subtotal + round(v_prod.precio * v_orden.cantidad, 2);
    v_lineas := v_lineas || jsonb_build_object(
      'producto_id', v_prod.id, 'nombre', v_prod.nombre, 'unidad', v_prod.unidad,
      'precio', v_prod.precio, 'cantidad', v_orden.cantidad);
  end loop;

  -- Descuento y beneficio de cliente frecuente (lo decide el comerciante).
  select f.descuento_pct, f.beneficio into v_pct, v_benef
  from public.clientes_frecuentes f where f.negocio_id = p_negocio and f.cliente_id = v_uid;
  v_pct := coalesce(v_pct, 0);
  v_desc := round(v_subtotal * v_pct / 100.0, 2);

  select * into v_perfil from public.perfiles where id = v_uid;
  insert into public.pedidos (
    id, negocio_id, cliente_id, cliente_nombre, cliente_telefono, entrega, direccion, pago, nota,
    items, subtotal, descuento_pct, descuento, total, beneficio, vence_en, si_falta
  ) values (
    v_id, p_negocio, v_uid, coalesce(v_perfil.nombre, 'Cliente'), coalesce(v_perfil.telefono, ''), p_entrega, v_dir, p_pago, v_nota,
    jsonb_array_length(v_lineas), v_subtotal, v_pct, v_desc, v_subtotal - v_desc, v_benef,
    now() + make_interval(mins => v_neg.apartado_minutos), p_si_falta
  );
  insert into public.detalle_pedido (pedido_id, producto_id, nombre, unidad, precio, cantidad)
  select v_id, l.producto_id, l.nombre, l.unidad, l.precio, l.cantidad
  from jsonb_to_recordset(v_lineas) as l (producto_id uuid, nombre text, unidad text, precio numeric, cantidad numeric);

  select * into v_ped from public.pedidos where id = v_id;
  perform public._aviso_chat(
    p_negocio, v_uid, v_uid,
    format('🛒 Pedido %s · %s %s · %s', v_ped.codigo, v_ped.items,
           case when v_ped.items = 1 then 'producto' else 'productos' end, public._dinero(v_ped.total)),
    'pedido', v_id);
  return v_ped;
end $$;

-- ───────────────────────────── 8. PERMISOS ─────────────────────────────

revoke all on function public.pedido_guarda_revision(), public._cambios_de_propuesta(uuid, text), public._resumen_cambios(jsonb),
  public._aplicar_cambios(uuid, text, uuid, text), public.pedido_proponer_cambios(uuid, jsonb, boolean),
  public.pedido_responder_cambios(uuid, text), public.crear_pedido(text, jsonb, text, text, text, text, text)
  from public, anon, authenticated;

grant execute on function public.pedido_proponer_cambios(uuid, jsonb, boolean) to authenticated;
grant execute on function public.pedido_responder_cambios(uuid, text) to authenticated;
grant execute on function public.crear_pedido(text, jsonb, text, text, text, text, text) to authenticated;

notify pgrst, 'reload schema';
