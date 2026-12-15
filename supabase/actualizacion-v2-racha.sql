-- ============================================================================
-- Mercaboot · versión 2 · Racha «Negocio al día»
-- Autor: José David Pérez Miguel
--
-- Solo AGREGA: no cambia ni quita nada de lo que ya existe, así que las apps anteriores siguen funcionando igual.
-- Se puede correr varias veces sin problema.
--
-- Qué hace:
--  1) negocios.racha_dias / racha_mejor / racha_ultimo / racha_descanso   La racha de cada negocio: cuántos días seguidos el comerciante
--     mantiene al día lo que ven sus clientes. Los clientes la leen junto con el resto del negocio (para el sello «Al día»).
--  2) negocio_dias_al_dia            Los días que contaron (solo los ve el dueño; sirve para dibujar su semana).
--  3) Un día cuenta cuando EL DUEÑO cambia un producto que ve el cliente (no los borradores), publica un aviso o toca
--     «Hoy todo sigue igual» (confirmar_al_dia). Lo que haga el sistema o un cliente no cuenta.
--  4) «Día de descanso»: si falta UN día, la racha no se rompe; solo se perdona uno cada 7 días.
--  5) Si el negocio cambia de dueño (se suelta o se reclama), la racha empieza de cero.
--
-- Cómo se cuida:
--  · Ninguna persona puede escribir la racha desde la app: las columnas no tienen permiso de edición, y la tabla de días solo se llena
--    con las funciones de abajo (que revisan que quien llama sea el dueño).
--  · La cuenta se hace en la base de datos, en hora de México (UTC−6, igual que el horario automático de los negocios).
--  · «confirmar_al_dia» se limita a 30 veces por hora por persona.
-- La misma cuenta está en src/lib/rachaNegocio.ts (con pruebas que las comparan).
-- ============================================================================

alter table public.negocios add column if not exists racha_dias integer not null default 0 check (racha_dias >= 0);
alter table public.negocios add column if not exists racha_mejor integer not null default 0 check (racha_mejor >= 0);
alter table public.negocios add column if not exists racha_ultimo date;
alter table public.negocios add column if not exists racha_descanso date;

create table if not exists public.negocio_dias_al_dia (
  negocio_id text not null references public.negocios (id) on delete cascade,
  dia        date not null,
  via        text not null check (via in ('producto', 'aviso', 'confirmo')),
  primary key (negocio_id, dia)
);
comment on table public.negocio_dias_al_dia is
  'Los días que contaron para la racha «Negocio al día». Solo lo llenan las funciones de racha; solo lo ve el dueño del negocio.';
alter table public.negocio_dias_al_dia enable row level security;
revoke all on table public.negocio_dias_al_dia from anon, authenticated;
grant select on table public.negocio_dias_al_dia to authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'negocio_dias_al_dia' and policyname = 'dias_al_dia_ver') then
    create policy dias_al_dia_ver on public.negocio_dias_al_dia for select to authenticated
      using (exists (select 1 from public.negocios n where n.id = negocio_id and n.dueno_id = (select auth.uid())));
  end if;
end $$;

-- La cuenta: dado cómo va la racha y el día de hoy, cómo queda. (Misma lógica que «marcarDia» en rachaNegocio.ts.)
create or replace function public._racha_siguiente(p_racha integer, p_mejor integer, p_ultimo date, p_descanso date, p_hoy date,
  out r_racha integer, out r_mejor integer, out r_ultimo date, out r_descanso date)
language plpgsql immutable set search_path = public as $$
declare
  v_brecha integer;
begin
  r_racha := coalesce(p_racha, 0);
  r_descanso := p_descanso;
  if p_ultimo is not null and p_ultimo >= p_hoy then
    -- Hoy ya contaba: no cambia nada.
    r_ultimo := p_ultimo;
  elsif p_ultimo is null then
    r_racha := 1; r_ultimo := p_hoy;
  else
    v_brecha := p_hoy - p_ultimo;
    r_ultimo := p_hoy;
    if v_brecha = 1 then
      r_racha := r_racha + 1;
    elsif v_brecha = 2 and (p_descanso is null or (p_hoy - 1) - p_descanso >= 7) then
      -- Ayer no contó, pero Boti perdona un día (uno cada 7 días).
      r_racha := r_racha + 1; r_descanso := p_hoy - 1;
    else
      r_racha := 1;
    end if;
  end if;
  r_mejor := greatest(coalesce(p_mejor, 0), r_racha);
end $$;

-- Cuenta el día de hoy para el negocio, SOLO si quien llama es su dueño.
create or replace function public._marcar_al_dia(p_negocio text, p_via text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_hoy date := (now() at time zone 'America/Mexico_City')::date;
  v_n public.negocios%rowtype;
  v_s record;
begin
  if auth.uid() is null or p_negocio is null then return; end if;
  select * into v_n from public.negocios where id = p_negocio and dueno_id = auth.uid();
  if not found then return; end if;
  if v_n.racha_ultimo is not null and v_n.racha_ultimo >= v_hoy then return; end if;
  insert into public.negocio_dias_al_dia (negocio_id, dia, via) values (p_negocio, v_hoy, p_via) on conflict do nothing;
  select * into v_s from public._racha_siguiente(v_n.racha_dias, v_n.racha_mejor, v_n.racha_ultimo, v_n.racha_descanso, v_hoy);
  update public.negocios
     set racha_dias = v_s.r_racha, racha_mejor = v_s.r_mejor, racha_ultimo = v_s.r_ultimo, racha_descanso = v_s.r_descanso
   where id = p_negocio;
  -- De paso se limpian los días de hace más de cuatro meses.
  if random() < 0.02 then
    delete from public.negocio_dias_al_dia where negocio_id = p_negocio and dia < v_hoy - 120;
  end if;
end $$;

-- Un producto que ve el cliente cambió (o se agregó): cuenta el día. Los borradores no cuentan.
create or replace function public.racha_por_producto() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.borrador, false) then return null; end if;
  if tg_op = 'INSERT' or new.actualizado is distinct from old.actualizado then
    perform public._marcar_al_dia(new.negocio_id, 'producto');
  end if;
  return null;
end $$;

create or replace trigger mercaboot_racha_producto after insert or update on public.productos
  for each row execute function public.racha_por_producto();

-- Un aviso nuevo del comerciante (se acabó, ya hay, promoción, regalo, cerrado hoy…) también cuenta.
create or replace function public.racha_por_aviso() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public._marcar_al_dia(new.negocio_id, 'aviso');
  return null;
end $$;

create or replace trigger mercaboot_racha_aviso after insert on public.avisos
  for each row execute function public.racha_por_aviso();

-- Si el negocio cambia de dueño, la racha empieza de cero (no se hereda).
create or replace function public.racha_cambia_dueno() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.dueno_id is distinct from old.dueno_id then
    new.racha_dias := 0; new.racha_mejor := 0; new.racha_ultimo := null; new.racha_descanso := null;
    delete from public.negocio_dias_al_dia where negocio_id = new.id;
  end if;
  return new;
end $$;

create or replace trigger mercaboot_racha_dueno before update of dueno_id on public.negocios
  for each row execute function public.racha_cambia_dueno();

-- «Hoy todo sigue igual»: el dueño confirma que revisó su lista y está al día. Devuelve cómo quedó su racha.
create or replace function public.confirmar_al_dia() returns table (racha integer, mejor integer, ultimo date, descanso date)
language plpgsql security definer set search_path = public as $$
declare
  v_id text;
begin
  if auth.uid() is null then raise exception 'No hay una sesión activa.'; end if;
  select n.id into v_id from public.negocios n where n.dueno_id = auth.uid();
  if v_id is null then raise exception 'Primero abre tu negocio.'; end if;
  perform public._limite('confirmar_al_dia', 30, 3600);
  perform public._marcar_al_dia(v_id, 'confirmo');
  return query select n.racha_dias, n.racha_mejor, n.racha_ultimo, n.racha_descanso from public.negocios n where n.id = v_id;
end $$;

-- Primero se cierra todo (también a «authenticated») y después se abre solo lo que usa la app.
revoke all on function public._racha_siguiente(integer, integer, date, date, date), public._marcar_al_dia(text, text),
  public.racha_por_producto(), public.racha_por_aviso(), public.racha_cambia_dueno(), public.confirmar_al_dia()
  from public, anon, authenticated;
grant execute on function public.confirmar_al_dia() to authenticated;

notify pgrst, 'reload schema';
