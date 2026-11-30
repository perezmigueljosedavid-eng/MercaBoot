-- ============================================================================
-- Mercaboot · versión 2 · reportar las recetas que escribe la IA
-- Autor: José David Pérez Miguel
--
-- Solo AGREGA una tabla y una función; no cambia nada de lo que ya existe (ni siquiera la tabla «reportes»), así que las apps
-- anteriores siguen funcionando igual. Se puede correr varias veces sin problema.
--
--   1) reportes_ia            Lo que la gente reporta de las recetas que escribe la IA («Ideas para cocinar»), con una copia de la
--                             receta tal como la vio. Nadie la lee desde la app: solo quien administra la base de datos
--                             (Supabase → Table Editor). Ver docs/MODERACION.md.
--   2) reportar_receta_ia()   Lo que usa la app.
--
-- Por qué existe: Google Play pide que toda app que genera contenido con IA tenga, dentro de la app, una forma de reportarlo, y
-- que esos reportes se usen para mejorar el filtrado. Aquí se guardan; cuando una receta resulta mala se bloquea en «recetas_ia»
-- (la instrucción está en docs/MODERACION.md) y no se vuelve a mostrar a nadie.
--
-- Depende de las partes anteriores: «recetas_ia» (actualizacion-receta-ia.sql), «_limite» y «_linea_limpia».
-- ============================================================================

-- 1) reportes_ia ----------------------------------------------------------------------------------------------------------
create table if not exists public.reportes_ia (
  id            uuid primary key default gen_random_uuid(),
  reportante_id uuid references auth.users (id) on delete set null,
  clase         text not null default 'receta' check (clase in ('receta')),
  -- Cómo se reconoce la receta en el caché «recetas_ia» (lo que se pidió, en minúsculas y sin acentos)
  clave         text not null check (char_length(clave) between 2 and 120),
  titulo        text not null check (char_length(titulo) between 1 and 160),
  -- Copia de la receta tal como la vio la persona (la manda su teléfono; sirve de pista, no de prueba)
  contenido     text check (contenido is null or char_length(contenido) <= 2000),
  motivo        text not null check (motivo in ('peligrosa', 'incorrecta', 'inapropiado', 'ofensivo', 'otro')),
  detalle       text check (detalle is null or char_length(detalle) <= 300),
  -- La fila de «recetas_ia» a la que corresponde, si se encontró (sin llave foránea: si se borra, el reporte se conserva)
  receta_id     uuid,
  estado        text not null default 'nuevo' check (estado in ('nuevo', 'revisado', 'atendido', 'descartado')),
  creado        timestamptz not null default now()
);
create unique index if not exists reportes_ia_uno_por_persona on public.reportes_ia (reportante_id, clase, clave) where reportante_id is not null;
create index if not exists reportes_ia_por_estado on public.reportes_ia (estado, creado desc);
create index if not exists reportes_ia_por_receta on public.reportes_ia (receta_id) where receta_id is not null;
comment on table public.reportes_ia is 'Reportes de la gente sobre recetas escritas por la IA. Se revisan en Supabase (Table Editor); ver docs/MODERACION.md.';
alter table public.reportes_ia enable row level security;
revoke all on public.reportes_ia from public, anon, authenticated;

-- 2) reportar_receta_ia ---------------------------------------------------------------------------------------------------
-- Reporta una receta escrita por la IA. Devuelve null si salió bien (también si ya la había reportado), o el motivo.
--   p_clave: la clave de la receta · p_titulo: su nombre · p_contenido: la receta en una sola línea (ingredientes y pasos)
--   p_motivo: peligrosa · incorrecta · inapropiado · ofensivo · otro
create or replace function public.reportar_receta_ia(p_clave text, p_titulo text, p_contenido text, p_motivo text, p_detalle text default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_clave text := public._linea_limpia(lower(coalesce(p_clave, '')), 120);
  v_titulo text := public._linea_limpia(p_titulo, 160);
  v_contenido text := public._linea_limpia(p_contenido, 2000);
  v_detalle text := public._linea_limpia(p_detalle, 300);
  v_receta uuid;
begin
  if v_uid is null then return 'Inicia sesión para continuar.'; end if;
  if p_motivo is null or p_motivo not in ('peligrosa', 'incorrecta', 'inapropiado', 'ofensivo', 'otro') then return 'Elige un motivo para el reporte.'; end if;
  if v_clave is null or char_length(v_clave) < 2 or v_titulo is null then return 'No encontré esa receta para reportarla.'; end if;
  perform public._limite('reportes_ia', 20, 3600);

  select r.id into v_receta from public.recetas_ia r where r.clave = v_clave;

  insert into public.reportes_ia (reportante_id, clase, clave, titulo, contenido, motivo, detalle, receta_id)
  values (v_uid, 'receta', v_clave, v_titulo, v_contenido, p_motivo, v_detalle, v_receta)
  on conflict (reportante_id, clase, clave) where reportante_id is not null do nothing;
  return null;
end $$;

-- Cerrada para todos y abierta solo para quien tiene la sesión iniciada (en Supabase las funciones nuevas nacen abiertas)
revoke all on function public.reportar_receta_ia(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.reportar_receta_ia(text, text, text, text, text) to authenticated;

notify pgrst, 'reload schema';
