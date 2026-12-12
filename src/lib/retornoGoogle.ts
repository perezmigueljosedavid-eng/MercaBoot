/**
 * Cuando la persona termina de entrar con Google, el navegador regresa a la app con una dirección como
 *   mercaboot://entrada-google#access_token=…&refresh_token=…      (todo bien)
 *   mercaboot://entrada-google#error=access_denied&error_description=…   (algo salió mal o dijo que no)
 * Aquí se lee esa dirección. Sin dependencias de la app, para poder probarlo solo.
 * Autor: José David Pérez Miguel
 */

export type RetornoGoogle = { ok: true; acceso: string; refresco: string } | { ok: false; cancelado: boolean; texto: string };

export function leerRetornoGoogle(url: string): RetornoGoogle {
  const fragmento = url.includes('#') ? url.slice(url.indexOf('#') + 1) : '';
  const consulta = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '';
  const q = new URLSearchParams(fragmento || consulta);
  const extra = new URLSearchParams(consulta);
  const error = q.get('error') ?? extra.get('error');
  if (error) {
    // «access_denied» es cuando la persona toca «Cancelar» en la pantalla de Google: no es un error que haya que mostrar.
    const cancelado = error === 'access_denied';
    return { ok: false, cancelado, texto: q.get('error_description') ?? extra.get('error_description') ?? error };
  }
  const acceso = q.get('access_token');
  const refresco = q.get('refresh_token');
  if (!acceso || !refresco) return { ok: false, cancelado: false, texto: 'Google no nos devolvió tu sesión.' };
  return { ok: true, acceso, refresco };
}
