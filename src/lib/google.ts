import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { leerRetornoGoogle } from './retornoGoogle';
import { supabase } from './supabase';

/**
 * Entrar con la cuenta de Google. Supabase (el servicio donde están las cuentas) hace el trabajo con Google; la app solo abre la
 * página de Google dentro del teléfono y, al regresar, guarda la sesión. Para que funcione hay que activar Google en Supabase
 * (guía: docs/GOOGLE.md). Mientras no esté activado, la app avisa con palabras sencillas.
 * Autor: José David Pérez Miguel
 */

/** A dónde regresa el navegador al terminar. Esta dirección también se agrega en Supabase (Authentication → URL Configuration). */
export const REDIRECCION_GOOGLE = 'mercaboot://entrada-google';

export type ResultadoGoogle =
  | { ok: true; acceso: string; refresco: string }
  | { ok: false; cancelado: boolean; texto: string };

export async function pedirSesionDeGoogle(): Promise<ResultadoGoogle> {
  const redirectTo = Linking.createURL('entrada-google');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error || !data?.url) {
    const m = (error?.message ?? '').toLowerCase();
    if (m.includes('provider') && (m.includes('not enabled') || m.includes('unsupported'))) {
      return { ok: false, cancelado: false, texto: 'Entrar con Google todavía no está activado. Por ahora entra con tu correo y contraseña.' };
    }
    return { ok: false, cancelado: false, texto: 'No pudimos abrir Google. Revisa tu internet e inténtalo de nuevo.' };
  }
  let r: WebBrowser.WebBrowserAuthSessionResult;
  try {
    r = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  } catch {
    return { ok: false, cancelado: false, texto: 'No pudimos abrir Google. Inténtalo de nuevo.' };
  }
  if (r.type !== 'success') return { ok: false, cancelado: true, texto: '' };
  const lectura = leerRetornoGoogle(r.url);
  if (!lectura.ok) {
    return { ok: false, cancelado: lectura.cancelado, texto: /provider|not enabled|unsupported/i.test(lectura.texto) ? 'Entrar con Google todavía no está activado. Por ahora entra con tu correo y contraseña.' : 'No pudimos entrar con Google. Inténtalo de nuevo.' };
  }
  return lectura;
}
