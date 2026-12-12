import { Platform } from 'react-native';
import { rutaDeAviso } from './avisosLogica';

/**
 * Avisos del navegador (versión web, en la computadora y en el iPhone con la app añadida a la pantalla de inicio).
 * Usa la función de «notificaciones» del navegador y un service worker mínimo (public/sw.js) para poder mostrarlas también en
 * los celulares. Nada de aquí puede tumbar la app: todo va en try/catch.
 *
 * Límite: avisan mientras la página (o la app instalada) esté abierta, aunque sea en otra pestaña o con la pantalla de otra
 * ventana encima. Con todo cerrado no llegan; para eso está la app de Android.
 * Autor: José David Pérez Miguel
 */

export type PermisoWeb = 'concedido' | 'bloqueado' | 'sin-preguntar' | 'no-disponible';

/** ¿Este navegador sabe mostrar avisos? (El iPhone solo cuando la app está añadida a la pantalla de inicio, iOS 16.4 o más nuevo.) */
export function soportaAvisosWeb(): boolean {
  return Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window;
}

export function permisoWeb(): PermisoWeb {
  if (!soportaAvisosWeb()) return 'no-disponible';
  const p = window.Notification.permission;
  return p === 'granted' ? 'concedido' : p === 'denied' ? 'bloqueado' : 'sin-preguntar';
}

/** Pide el permiso al navegador. Tiene que llamarse al tocar un botón (los navegadores no dejan pedirlo solos). */
export async function pedirPermisoWeb(): Promise<PermisoWeb> {
  if (!soportaAvisosWeb()) return 'no-disponible';
  try {
    await window.Notification.requestPermission();
  } catch {
    // Safari antiguo usa otra forma; si falla, se lee el estado como quedó
  }
  return permisoWeb();
}

let registro: Promise<ServiceWorkerRegistration | null> | null = null;

/** Una dirección junto al manifiesto de la página (así sirve en cualquier carpeta, como /MercaBoot/); si no, en la raíz del sitio. */
function junto(archivo: string): string {
  try {
    const manifiesto = document.querySelector('link[rel="manifest"]')?.getAttribute('href') ?? '';
    if (manifiesto && !manifiesto.includes('%BASE%')) return new URL(archivo, new URL(manifiesto, window.location.href)).href;
  } catch {
    // se usa la raíz del sitio
  }
  return new URL(`/${archivo}`, window.location.origin).href;
}

/** Deja listo el service worker (una sola vez). Devuelve null si el navegador no lo permite. */
export function prepararServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (registro) return registro;
  registro = (async () => {
    try {
      if (!soportaAvisosWeb() || !('serviceWorker' in navigator)) return null;
      const url = junto('sw.js');
      const r = await navigator.serviceWorker.register(url);
      return (await Promise.race([navigator.serviceWorker.ready, new Promise<null>((ok) => setTimeout(() => ok(null), 4000))])) ?? r;
    } catch {
      return null;
    }
  })();
  return registro;
}

export interface AvisoParaMostrar {
  titulo: string;
  cuerpo: string;
  /** Pantalla que se abre al tocarlo (solo las de la app). */
  ruta?: string;
  /** Un mismo aviso con la misma etiqueta se reemplaza en lugar de repetirse. */
  etiqueta?: string;
}

/** Muestra un aviso del navegador. Devuelve false si no se pudo (sin permiso, navegador sin soporte…). */
export async function mostrarAvisoWeb(a: AvisoParaMostrar): Promise<boolean> {
  if (permisoWeb() !== 'concedido') return false;
  const ruta = rutaDeAviso(a.ruta) ?? '/';
  const opciones: NotificationOptions = { body: a.cuerpo, tag: a.etiqueta, data: { ruta }, icon: junto('icon-192.png') };
  try {
    const sw = await prepararServiceWorker();
    if (sw) {
      await sw.showNotification(a.titulo, opciones);
      return true;
    }
  } catch {
    // se prueba sin service worker
  }
  try {
    const n = new window.Notification(a.titulo, opciones);
    n.onclick = () => {
      try {
        window.focus();
        n.close();
        avisarAbrir(ruta);
      } catch {
        // la persona abre la pantalla a mano
      }
    };
    return true;
  } catch {
    return false;
  }
}

/* ───────── al tocar un aviso ───────── */

const oyentes = new Set<(ruta: string) => void>();
function avisarAbrir(ruta: string) {
  for (const f of oyentes) f(ruta);
}

let escuchandoSw = false;

/** Se llama con la ruta cuando la persona toca un aviso del navegador. Devuelve la función que deja de escuchar. */
export function alTocarAvisoWeb(f: (ruta: string) => void): () => void {
  if (!soportaAvisosWeb()) return () => {};
  oyentes.add(f);
  if (!escuchandoSw && 'serviceWorker' in navigator) {
    escuchandoSw = true;
    try {
      navigator.serviceWorker.addEventListener('message', (e: MessageEvent) => {
        const d = e.data as { tipo?: unknown; ruta?: unknown } | null;
        if (d && d.tipo === 'abrir-aviso') {
          const ruta = rutaDeAviso(d.ruta) ?? '/';
          avisarAbrir(ruta);
        }
      });
    } catch {
      escuchandoSw = false;
    }
  }
  return () => {
    oyentes.delete(f);
  };
}

/** ¿La persona está mirando esta página ahora mismo? (Si no, el aviso va al navegador; si sí, dentro de la app.) */
export function paginaALaVista(): boolean {
  try {
    return document.visibilityState === 'visible' && document.hasFocus();
  } catch {
    return true;
  }
}
