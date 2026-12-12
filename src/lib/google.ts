import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config';
import { leerRetornoGoogle } from './retornoGoogle';

/**
 * Entrar con la cuenta de Google. Supabase (el servicio donde están las cuentas) hace el trabajo con Google; la app solo abre la
 * página de Google dentro del teléfono y, al regresar, guarda la sesión. Para que funcione hay que activar Google en Supabase
 * (guía: docs/GOOGLE.md). Mientras no esté activado, la app avisa con palabras sencillas.
 *
 * Seguridad (flujo PKCE): al abrir Google la app crea un secreto de un solo uso que se queda solo en la memoria del teléfono.
 * Google regresa a la app con un «código» que sin ese secreto no sirve de nada. Así, si otra app del teléfono alcanzara a ver
 * la dirección de regreso (mercaboot://…), no podría entrar a la cuenta de nadie. Por eso se usa un cliente aparte, solo para
 * esto y sin guardar nada en disco; la sesión de verdad se guarda después en el cliente normal de la app.
 * Autor: José David Pérez Miguel
 */

/** A dónde regresa el navegador al terminar. Esta dirección también se agrega en Supabase (Authentication → URL Configuration). */
export const REDIRECCION_GOOGLE = 'mercaboot://entrada-google';

/** En la versión web (computadora y iPhone en Safari) todavía no está el regreso desde Google: ahí se entra con correo y contraseña. */
export const GOOGLE_DISPONIBLE = Platform.OS !== 'web';

export type ResultadoGoogle =
  | { ok: true; acceso: string; refresco: string }
  | { ok: false; cancelado: boolean; texto: string };

const NO_ACTIVADO = 'Entrar con Google todavía no está activado. Por ahora entra con tu correo y contraseña.';
const NO_ABRE = 'No pudimos abrir Google. Revisa tu internet e inténtalo de nuevo.';
const NO_ENTRA = 'No pudimos entrar con Google. Inténtalo de nuevo.';

const pareceNoActivado = (m: string) => /provider|not enabled|unsupported|disabled/i.test(m);

/** Un cliente de usar y tirar para esta entrada: PKCE, sin guardar la sesión en el teléfono ni renovarla. */
function clienteDeEntrada(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { flowType: 'pkce', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'mercaboot-entrada-google' },
  });
}

export async function pedirSesionDeGoogle(): Promise<ResultadoGoogle> {
  const redirectTo = Linking.createURL('entrada-google');
  const cliente = clienteDeEntrada();
  const { data, error } = await cliente.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error || !data?.url) {
    return { ok: false, cancelado: false, texto: pareceNoActivado(error?.message ?? '') ? NO_ACTIVADO : NO_ABRE };
  }
  let r: WebBrowser.WebBrowserAuthSessionResult;
  try {
    r = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  } catch {
    return { ok: false, cancelado: false, texto: NO_ABRE };
  }
  if (r.type !== 'success') return { ok: false, cancelado: true, texto: '' };
  const lectura = leerRetornoGoogle(r.url);
  if (!lectura.ok) {
    return { ok: false, cancelado: lectura.cancelado, texto: pareceNoActivado(lectura.texto) ? NO_ACTIVADO : NO_ENTRA };
  }
  const { data: canje, error: errCanje } = await cliente.auth.exchangeCodeForSession(lectura.codigo);
  if (errCanje || !canje?.session) return { ok: false, cancelado: false, texto: NO_ENTRA };
  return { ok: true, acceso: canje.session.access_token, refresco: canje.session.refresh_token };
}
