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

/**
 * ¿Esta dirección es el regreso de Google a la app (mercaboot://entrada-google?code=…)? No es una pantalla: la lee `pedirSesionDeGoogle`
 * cuando el navegador se cierra. Si el enrutador de la app también intentara abrirla como pantalla, caería en «No encontramos esa
 * página» (la lupa verde) a los pocos segundos de elegir la cuenta, así que `src/app/+native-intent.ts` la ignora con esto.
 */
export function esRegresoDeGoogle(direccion: string): boolean {
  return /^(?:[a-z][a-z0-9+.-]*:\/{0,3}|\/)?(?:[^/?#]*\/--\/)?entrada-google(?:[/?#]|$)/i.test(direccion.trim());
}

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


/* ───────── versión web ───────── */

/**
 * En la web no hay una ventana aparte: la página se va a Google y Google regresa a la misma página con «?code=…». Para eso se
 * guarda, solo en esta pestaña (sessionStorage), el secreto de un solo uso del flujo PKCE y una marca de que se salió a Google.
 * Sin la marca, un «?code=» cualquiera que alguien ponga en la dirección se ignora.
 */
export const MARCA_GOOGLE_WEB = 'mercaboot:google-web';
export const LLAVE_GOOGLE_WEB = 'mercaboot-entrada-google';

/** Una marca que dura poco: si la persona se quedó mucho tiempo en Google, mejor empezar de nuevo. */
export const VIDA_DE_LA_MARCA_MS = 15 * 60_000;

export interface MarcaGoogleWeb {
  /** Si venía a abrir su negocio o a comprar (para llevarla a la pantalla correcta al volver). */
  rol: 'cliente' | 'comerciante' | null;
  /** Cuándo salió hacia Google (ms). */
  en: number;
}

export function armarMarcaGoogleWeb(rol: string | undefined, ahora = Date.now()): string {
  const r = rol === 'cliente' || rol === 'comerciante' ? rol : null;
  return JSON.stringify({ rol: r, en: ahora } satisfies MarcaGoogleWeb);
}

/** Lee la marca; devuelve null si no hay, está mal escrita o ya caducó. */
export function leerMarcaGoogleWeb(bruto: string | null | undefined, ahora = Date.now()): MarcaGoogleWeb | null {
  if (!bruto) return null;
  try {
    const j = JSON.parse(bruto) as Partial<MarcaGoogleWeb>;
    if (typeof j.en !== 'number' || ahora - j.en > VIDA_DE_LA_MARCA_MS || j.en > ahora + 60_000) return null;
    return { rol: j.rol === 'cliente' || j.rol === 'comerciante' ? j.rol : null, en: j.en };
  } catch {
    return null;
  }
}

/**
 * A dónde debe regresar Google en la web: siempre a la raíz de la app (por ejemplo https://usuario.github.io/MercaBoot/), nunca a
 * una pantalla suelta. Esa dirección es la que se agrega en Supabase (Authentication → URL Configuration → Redirect URLs).
 * En una página publicada en `urlWeb` se usa esa; en cualquier otra (tu computadora, un servidor local) se usa la raíz de ese sitio.
 */
export function raizParaRegreso(origenActual: string, urlWeb: string): string {
  let publica: URL | null = null;
  try {
    publica = new URL(urlWeb);
  } catch {
    publica = null;
  }
  if (publica && publica.origin === origenActual) return `${publica.origin}${publica.pathname.replace(/\/+$/, '')}/`;
  return `${origenActual.replace(/\/+$/, '')}/`;
}

export interface AlmacenSimple {
  getItem: (k: string) => string | null;
  setItem: (k: string, v: string) => void;
  removeItem: (k: string) => void;
}

/**
 * El cliente de Supabase solo necesita recordar el secreto del flujo PKCE (termina en «-code-verifier») mientras la página va a
 * Google y regresa. Este almacén guarda ESO y nada más: la sesión (los tokens) nunca se escribe aquí.
 */
export function almacenSoloVerificador(base: AlmacenSimple): AlmacenSimple {
  const esVerificador = (k: string) => k.endsWith('-code-verifier');
  return {
    getItem: (k) => (esVerificador(k) ? base.getItem(k) : null),
    setItem: (k, v) => {
      if (esVerificador(k)) base.setItem(k, v);
    },
    removeItem: (k) => {
      if (esVerificador(k)) base.removeItem(k);
    },
  };
}

/**
 * Lee lo que contesta Supabase en `/auth/v1/settings` (qué formas de entrar están encendidas) y dice si Google lo está.
 * `null` = no se pudo saber (la respuesta no trae esa información): en ese caso se intenta entrar de todos modos.
 */
export function googleActivadoSegun(ajustes: unknown): boolean | null {
  if (!ajustes || typeof ajustes !== 'object') return null;
  const externo = (ajustes as { external?: unknown }).external;
  if (!externo || typeof externo !== 'object') return null;
  const google = (externo as { google?: unknown }).google;
  return typeof google === 'boolean' ? google : null;
}
