/**
 * Cuando la persona termina de entrar con Google, el navegador regresa a la app con una dirección como
 *   mercaboot://entrada-google?code=…                                    (todo bien: un código de un solo uso)
 *   mercaboot://entrada-google?error=access_denied&error_description=…   (algo salió mal o dijo que no)
 * Aquí se lee esa dirección. Sin dependencias de la app, para poder probarlo solo.
 *
 * Seguridad: la app solo acepta un «código» (flujo PKCE). Ese código no sirve de nada sin el secreto que la app guardó en
 * memoria al abrir Google, así que aunque otra app del teléfono alcanzara a ver la dirección, no podría entrar a la cuenta.
 * Una dirección que traiga una sesión ya hecha (access_token) se ignora a propósito.
 * Autor: José David Pérez Miguel
 */

export type RetornoGoogle = { ok: true; codigo: string } | { ok: false; cancelado: boolean; texto: string };

export function leerRetornoGoogle(url: string): RetornoGoogle {
  const sinFragmento = url.split('#')[0] ?? '';
  const fragmento = url.includes('#') ? url.slice(url.indexOf('#') + 1) : '';
  const consulta = sinFragmento.includes('?') ? sinFragmento.slice(sinFragmento.indexOf('?') + 1) : '';
  const q = new URLSearchParams(consulta);
  const f = new URLSearchParams(fragmento);
  const error = q.get('error') ?? f.get('error');
  if (error) {
    // «access_denied» es cuando la persona toca «Cancelar» en la pantalla de Google: no es un error que haya que mostrar.
    return { ok: false, cancelado: error === 'access_denied', texto: q.get('error_description') ?? f.get('error_description') ?? error };
  }
  const codigo = q.get('code');
  if (!codigo || codigo.length < 8 || codigo.length > 300 || !/^[A-Za-z0-9._~-]+$/.test(codigo)) {
    return { ok: false, cancelado: false, texto: 'Google no nos devolvió un código válido.' };
  }
  return { ok: true, codigo };
}
