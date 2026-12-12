-- Mercaboot · versión 2 · Endurecer la base de datos (revisión de seguridad de diciembre de 2026)
-- Autor: José David Pérez Miguel
--
-- La revisión de seguridad de Supabase avisó de una función sin «search_path» fijo. Aquí se fija. No cambia lo que hace la
-- función (solo revisa que una lista de textos sea corta) y no borra nada; se puede correr varias veces.

alter function public.lista_de_textos_cortos(text[], integer, integer) set search_path = public, pg_temp;

notify pgrst, 'reload schema';
