/**
 * Ayuda para las pruebas de la función del servidor: la función real se escribió para Deno, donde se pide la librería de
 * Supabase como «npm:@supabase/supabase-js@2». Node no entiende esa forma, así que aquí se cambia por un cliente de mentira.
 */
export async function resolve(especificador, contexto, siguiente) {
  if (especificador === 'npm:@supabase/supabase-js@2') {
    return { url: new URL('./supabase-falso.mjs', import.meta.url).href, shortCircuit: true };
  }
  return siguiente(especificador, contexto);
}
