import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { SUPABASE_ANON_KEY, SUPABASE_URL, URL_WEB } from '../config';
import type { Rol } from '../data/tipos';
import {
  almacenSoloVerificador,
  armarMarcaGoogleWeb,
  LLAVE_GOOGLE_WEB,
  leerMarcaGoogleWeb,
  leerRetornoGoogle,
  googleActivadoSegun,
  MARCA_GOOGLE_WEB,
  raizParaRegreso,
} from './retornoGoogle';

/**
 * Entrar con la cuenta de Google. Supabase (el servicio donde están las cuentas) hace el trabajo con Google; la app solo abre la
 * página de Google dentro del teléfono y, al regresar, guarda la sesión. Para que funcione hay que activar Google en Supabase
 * (guía: docs/GOOGLE.md). Mientras no esté activado, la app avisa con palabras sencillas.
 *
 * Seguridad (flujo PKCE): al abrir Google la app crea un secreto de un solo uso que se queda solo en la memoria del teléfono.
 * Google regresa a la app con un «código» que sin ese secreto no sirve de nada. Así, si otra app del teléfono alcanzara a ver
 * la dirección de regreso (mercaboot://…), no podría entrar a la cuenta de nadie. Por eso se usa un cliente aparte, solo para
 * esto y sin guardar nada en disco; la sesión de verdad se guarda después en el cliente normal de la app.
 *
 * En la web (computadora y iPhone) no hay una ventana aparte: la página se va a Google y Google la regresa a la raíz de la app con
 * «?code=…». El secreto de un solo uso se guarda, solo en esa pestaña, mientras tanto (ver `retornoGoogle.ts`), y al volver
 * `completarEntradaGoogleWeb()` lo cambia por la sesión y limpia la dirección.
 * Autor: José David Pérez Miguel
 */

/** A dónde regresa el navegador al terminar. Esta dirección también se agrega en Supabase (Authentication → URL Configuration). */
export const REDIRECCION_GOOGLE = 'mercaboot://entrada-google';

export type ResultadoGoogle =
  | { ok: true; acceso: string; refresco: string }
  | { ok: false; cancelado: boolean; texto: string };

const NO_ACTIVADO = 'Entrar con Google todavía no está activado. Por ahora entra con tu correo y contraseña.';
const NO_ABRE = 'No pudimos abrir Google. Revisa tu internet e inténtalo de nuevo.';
const NO_ENTRA = 'No pudimos entrar con Google. Inténtalo de nuevo.';

const pareceNoActivado = (m: string) => /provider|not enabled|unsupported|disabled/i.test(m);

/**
 * ¿Está encendido «Google» en Supabase? Se pregunta antes de mandar a la persona a Google: si no lo está, Supabase contesta con
 * una página de texto («Unsupported provider: provider is not enabled») y la persona se queda ahí sin saber qué pasó.
 * Devuelve null si no se pudo saber (sin internet, tarda mucho…): entonces se intenta entrar como siempre.
 */
async function googleEstaActivado(): Promise<boolean | null> {
  const corte = typeof AbortController === 'function' ? new AbortController() : null;
  const reloj = corte ? setTimeout(() => corte.abort(), 6000) : null;
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_ANON_KEY }, signal: corte?.signal });
    if (!r.ok) return null;
    return googleActivadoSegun(await r.json());
  } catch {
    return null;
  } finally {
    if (reloj) clearTimeout(reloj);
  }
}

/** Un cliente de usar y tirar para esta entrada: PKCE, sin guardar la sesión en el teléfono ni renovarla. */
function clienteDeEntrada(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { flowType: 'pkce', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'mercaboot-entrada-google' },
  });
}

/** Cliente de entrada para la web: el secreto PKCE vive en sessionStorage (solo esta pestaña) y la sesión no se guarda. */
function clienteDeEntradaWeb(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      flowType: 'pkce',
      persistSession: true, // necesario para que el secreto PKCE se guarde en «storage»; el almacén de abajo no deja guardar la sesión
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: LLAVE_GOOGLE_WEB,
      storage: almacenSoloVerificador(window.sessionStorage),
    },
  });
}

/** Web: guarda la marca, abre Google en esta misma pestaña y no regresa (la página se recarga al volver). */
async function irAGoogleWeb(rol: Rol | undefined): Promise<ResultadoGoogle> {
  if ((await googleEstaActivado()) === false) return { ok: false, cancelado: false, texto: NO_ACTIVADO };
  try {
    const cliente = clienteDeEntradaWeb();
    const redirectTo = raizParaRegreso(window.location.origin, URL_WEB);
    const { data, error } = await cliente.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
    });
    if (error || !data?.url) return { ok: false, cancelado: false, texto: pareceNoActivado(error?.message ?? '') ? NO_ACTIVADO : NO_ABRE };
    window.sessionStorage.setItem(MARCA_GOOGLE_WEB, armarMarcaGoogleWeb(rol));
    window.location.assign(data.url);
  } catch {
    return { ok: false, cancelado: false, texto: NO_ABRE };
  }
  // La página se va a Google: el botón se queda en «Abriendo Google…». Si la persona regresa con «atrás» y la página sigue aquí, se libera.
  return new Promise((resolver) => setTimeout(() => resolver({ ok: false, cancelado: true, texto: '' }), 8000));
}

/**
 * Web: al abrir la app, si la persona venía de Google, cambia el código de la dirección por la sesión.
 * Devuelve null si no venía de Google (lo normal); si venía, el resultado y el rol con el que entró.
 */
export async function completarEntradaGoogleWeb(): Promise<(ResultadoGoogle & { rol: Rol | null }) | null> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  let marca = null;
  try {
    marca = leerMarcaGoogleWeb(window.sessionStorage.getItem(MARCA_GOOGLE_WEB));
  } catch {
    return null;
  }
  const direccion = window.location.href;
  const traeAlgo = /[?&#](code|error)=/.test(direccion);
  if (!marca || !traeAlgo) return null;
  // Se limpia primero: ni la marca ni el «?code=» se quedan en la dirección ni se usan dos veces.
  try {
    window.sessionStorage.removeItem(MARCA_GOOGLE_WEB);
    window.history.replaceState(null, '', window.location.pathname);
  } catch {
    // no pasa nada si el navegador no deja limpiar la dirección
  }
  const lectura = leerRetornoGoogle(direccion);
  if (!lectura.ok) {
    return { ok: false, cancelado: lectura.cancelado, texto: pareceNoActivado(lectura.texto) ? NO_ACTIVADO : NO_ENTRA, rol: marca.rol };
  }
  try {
    const { data, error } = await clienteDeEntradaWeb().auth.exchangeCodeForSession(lectura.codigo);
    if (error || !data?.session) return { ok: false, cancelado: false, texto: NO_ENTRA, rol: marca.rol };
    return { ok: true, acceso: data.session.access_token, refresco: data.session.refresh_token, rol: marca.rol };
  } catch {
    return { ok: false, cancelado: false, texto: NO_ENTRA, rol: marca.rol };
  }
}

/**
 * `alRegresar` avisa cuando la persona ya eligió su cuenta y volvió a la app (solo en el teléfono), para que el botón deje de decir
 * «Abriendo Google…» y diga «Entrando…» mientras se termina de entrar.
 */
export async function pedirSesionDeGoogle(rol?: Rol, alRegresar?: () => void): Promise<ResultadoGoogle> {
  if (Platform.OS === 'web') return irAGoogleWeb(rol);
  if ((await googleEstaActivado()) === false) return { ok: false, cancelado: false, texto: NO_ACTIVADO };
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
  alRegresar?.();
  const lectura = leerRetornoGoogle(r.url);
  if (!lectura.ok) {
    return { ok: false, cancelado: lectura.cancelado, texto: pareceNoActivado(lectura.texto) ? NO_ACTIVADO : NO_ENTRA };
  }
  const { data: canje, error: errCanje } = await cliente.auth.exchangeCodeForSession(lectura.codigo);
  if (errCanje || !canje?.session) return { ok: false, cancelado: false, texto: NO_ENTRA };
  return { ok: true, acceso: canje.session.access_token, refresco: canje.session.refresh_token };
}
