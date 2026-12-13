import { URL_WEB } from '../config';

/**
 * Enlaces para compartir un negocio (el cartel con QR que se pega en el escaparate está en `cartel.ts`).
 *
 * El enlace que se comparte es de la versión web (GitHub Pages) y no de la app: así se puede tocar desde WhatsApp, un mensaje
 * o la cámara del celular aunque quien lo recibe todavía no tenga Mercaboot instalado. Quien ya tiene la app puede leer el mismo
 * QR desde «Escanear QR de un negocio» (la app entiende tanto este enlace como el de la app: mercaboot://negocio/…).
 * Autor: José David Pérez Miguel
 */

const ESQUEMA_APP = 'mercaboot://negocio/';

/** Un id de negocio válido: letras, números y unos pocos signos (los ids reales son números largos o con guiones). */
const ID_VALIDO = /^(?!\.+$)[A-Za-z0-9._~:@-]{1,80}$/;

const quitarDiagonales = (t: string) => t.replace(/\/+$/, '');

/** El enlace que se comparte de un negocio. */
export function enlaceDeNegocio(id: string): string {
  return `${quitarDiagonales(URL_WEB)}/negocio/${encodeURIComponent(id)}`;
}

/** Quita lo que va después del id: diagonal final, ?consulta y #ancla. */
function soloElId(resto: string): string | null {
  const m = resto.match(/^([^/?#]+)\/?(?:[?#].*)?$/);
  if (!m) return null;
  let id: string;
  try {
    id = decodeURIComponent(m[1]);
  } catch {
    return null;
  }
  return ID_VALIDO.test(id) ? id : null;
}

/**
 * Saca el id del negocio de lo que leyó la cámara. Sirve el enlace web de Mercaboot y el de la app. Cualquier otro texto o
 * enlace (de otro sitio, aunque diga «negocio») da `null`: así un QR ajeno no abre nada.
 */
export function idDeNegocioEnTexto(texto: string, base: string = URL_WEB): string | null {
  const t = (texto ?? '').trim();
  if (!t || t.length > 400) return null;

  if (t.toLowerCase().startsWith(ESQUEMA_APP)) return soloElId(t.slice(ESQUEMA_APP.length));

  const prefijo = `${quitarDiagonales(base)}/negocio/`;
  if (t.toLowerCase().startsWith(prefijo.toLowerCase())) return soloElId(t.slice(prefijo.length));
  return null;
}

/** La ruta de la app (/negocio/ID) si la dirección abierta es la de un negocio; si no, `null`. Se usa para «recordar» a dónde iba. */
export function rutaDeNegocio(ruta: string): string | null {
  const m = (ruta ?? '').match(/^\/negocio\/([^/?#]+)\/?$/);
  if (!m) return null;
  let id: string;
  try {
    id = decodeURIComponent(m[1]);
  } catch {
    return null;
  }
  return ID_VALIDO.test(id) ? `/negocio/${encodeURIComponent(id)}` : null;
}

/* ───────── destino pendiente: quien abre un enlace de un negocio sin tener sesión lo ve al entrar ───────── */

/** Cuánto tiempo se recuerda a dónde iba la persona (el tiempo de crear su cuenta o iniciar sesión). */
const VIGENCIA_DESTINO_MS = 10 * 60 * 1000;

let destinoPendiente: { ruta: string; en: number } | null = null;

/** Guarda a dónde iba la persona (solo páginas de negocios) para llevarla ahí después de iniciar sesión o crear su cuenta. */
export function recordarDestino(ruta: string | null, ahora: number = Date.now()): void {
  const r = ruta ? rutaDeNegocio(ruta) : null;
  destinoPendiente = r ? { ruta: r, en: ahora } : null;
}

/** El destino guardado, si sigue vigente (10 minutos). No lo borra: varias pantallas pueden consultarlo al entrar. */
export function verDestino(ahora: number = Date.now()): string | null {
  if (!destinoPendiente) return null;
  return ahora - destinoPendiente.en <= VIGENCIA_DESTINO_MS ? destinoPendiente.ruta : null;
}

export function olvidarDestino(): void {
  destinoPendiente = null;
}

/* ───────── mensajes ───────── */

/** El texto que se manda por WhatsApp, mensaje o correo. */
export function mensajeParaCompartir(nombre: string, id: string): string {
  return `Mira «${nombre.trim()}» en Mercaboot: lo que hay hoy, los precios y cómo llegar.\n${enlaceDeNegocio(id)}`;
}

/** Enlace que abre WhatsApp (o su página web) con el mensaje ya escrito para elegir a quién enviarlo. */
export function enlaceDeWhatsApp(mensaje: string): string {
  return `https://wa.me/?text=${encodeURIComponent(mensaje)}`;
}

/** Nombre de archivo seguro para el cartel (sin acentos, espacios ni signos raros). */
export function nombreDeArchivoCartel(nombre: string): string {
  const limpio = nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `Cartel-Mercaboot-${limpio || 'mi-negocio'}.pdf`;
}

export function escaparHtml(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
