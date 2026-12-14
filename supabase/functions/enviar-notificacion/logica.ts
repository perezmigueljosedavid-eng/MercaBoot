/**
 * Lógica pura de «enviar-notificacion» (sin Deno ni Supabase, para poder probarla con Node).
 * Autor: José David Pérez Miguel
 *
 * Aquí está lo que NO depende del servidor: leer la cuenta de servicio de Firebase, firmar el pase (JWT RS256) para pedir
 * permiso a Google, armar el mensaje de Firebase Cloud Messaging (FCM v1) y decidir si un teléfono ya no sirve.
 */

export interface CuentaDeServicio {
  project_id: string;
  client_email: string;
  private_key: string;
}

/** Lee el secreto FCM_SERVICE_ACCOUNT (el archivo JSON que baja Firebase). `null` si falta o no sirve. */
export function leerCuentaDeServicio(texto: string | undefined | null): CuentaDeServicio | null {
  if (!texto) return null;
  try {
    const j = JSON.parse(texto) as Partial<CuentaDeServicio> | null;
    if (!j || typeof j !== 'object') return null;
    if (typeof j.project_id !== 'string' || !/^[a-z][a-z0-9-]{4,60}$/.test(j.project_id)) return null;
    if (typeof j.client_email !== 'string' || !/^[^@\s]+@[^@\s]+$/.test(j.client_email)) return null;
    if (typeof j.private_key !== 'string' || !j.private_key.includes('BEGIN PRIVATE KEY')) return null;
    return { project_id: j.project_id, client_email: j.client_email, private_key: j.private_key };
  } catch {
    return null;
  }
}

const aBase64Url = (bytes: Uint8Array): string => {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const textoABase64Url = (t: string): string => aBase64Url(new TextEncoder().encode(t));

/** «-----BEGIN PRIVATE KEY-----…» → los bytes de la llave (formato PKCS#8). */
export function pemABytes(pem: string): Uint8Array<ArrayBuffer> {
  const cuerpo = pem.replace(/-----BEGIN PRIVATE KEY-----/, '').replace(/-----END PRIVATE KEY-----/, '').replace(/\s+/g, '');
  const bin = atob(cuerpo);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export const ALCANCE_FCM = 'https://www.googleapis.com/auth/firebase.messaging';
export const URL_TOKEN_GOOGLE = 'https://oauth2.googleapis.com/token';

/** El pase firmado que se cambia por un token de acceso de Google (dura 1 hora como máximo). */
export async function crearJwt(cuenta: CuentaDeServicio, ahoraSeg: number): Promise<string> {
  const cabecera = textoABase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const carga = textoABase64Url(
    JSON.stringify({ iss: cuenta.client_email, scope: ALCANCE_FCM, aud: URL_TOKEN_GOOGLE, iat: ahoraSeg, exp: ahoraSeg + 3300 }),
  );
  const llave = await crypto.subtle.importKey(
    'pkcs8',
    pemABytes(cuenta.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const firma = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', llave, new TextEncoder().encode(`${cabecera}.${carga}`));
  return `${cabecera}.${carga}.${aBase64Url(new Uint8Array(firma))}`;
}

export interface AvisoParaEnviar {
  titulo: string;
  cuerpo: string;
  ruta: string;
  canal: string;
  tipo: string;
}

const CANALES = new Set(['mensajes', 'pedidos', 'avisos']);

/** Solo rutas internas de la app (nada de direcciones externas). */
export function rutaSegura(ruta: unknown): string {
  return typeof ruta === 'string' && /^\/[A-Za-z0-9_\-/]{1,120}$/.test(ruta) && !ruta.includes('//') ? ruta : '/';
}

/** El texto sin saltos raros y con un largo máximo. */
export function limpiarTexto(t: unknown, max: number): string {
  const s = typeof t === 'string' ? t.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim() : '';
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

/** El grupo de botones que lleva el aviso de un mensaje (la app lo registra con el mismo nombre: «Responder» con cuadro de texto). */
export const CATEGORIA_DE_MENSAJE = 'mensaje';

/**
 * El mensaje de FCM v1 para un teléfono.
 *
 * Los avisos de MENSAJE van como «solo datos» (sin el bloque `notification`): así la app es quien arma el aviso, también con la
 * app cerrada, y puede ponerle el botón «Responder» con cuadro para escribir (`categoryId`). Si fueran un `notification`
 * normal, Android los dibujaría él solo y no dejaría poner botones. Un teléfono con el APK anterior también los muestra (con
 * título y texto), solo que sin el botón. Los demás avisos (pedidos, tiendas, productos) siguen igual que siempre.
 */
export function construirMensaje(token: string, a: AvisoParaEnviar): { message: Record<string, unknown> } {
  const canal = CANALES.has(a.canal) ? a.canal : 'avisos';
  const titulo = limpiarTexto(a.titulo, 65) || 'Mercaboot';
  const cuerpo = limpiarTexto(a.cuerpo, 160);
  const ruta = rutaSegura(a.ruta);
  const tipo = limpiarTexto(a.tipo, 20);
  // (El aviso de prueba también lleva el botón: así se comprueba todo el camino sin necesitar otra cuenta.)
  if ((a.tipo === 'mensaje' || a.tipo === 'prueba') && canal === 'mensajes') {
    return {
      message: {
        token,
        // `title` y `message` son los nombres que lee la app para armar el aviso; `channelId` y `categoryId`, el canal y los botones.
        data: { title: titulo, message: cuerpo, ruta, tipo, canal, channelId: canal, categoryId: CATEGORIA_DE_MENSAJE },
        android: { priority: 'HIGH' },
      },
    };
  }
  return {
    message: {
      token,
      notification: { title: titulo, body: cuerpo },
      data: { ruta, tipo, canal },
      android: {
        priority: 'HIGH',
        notification: { channel_id: canal },
      },
    },
  };
}

/** ¿FCM dice que este teléfono ya no existe (se desinstaló la app o cambió su código)? Entonces se borra de la lista. */
export function esTelefonoInvalido(status: number, cuerpo: unknown): boolean {
  if (status === 404) return true;
  const e = (cuerpo as { error?: { status?: string; message?: string; details?: { errorCode?: string }[] } } | null)?.error;
  if (!e) return false;
  if (e.status === 'NOT_FOUND') return true;
  if (e.details?.some((d) => d.errorCode === 'UNREGISTERED')) return true;
  // «The registration token is not a valid FCM registration token»
  return status === 400 && e.status === 'INVALID_ARGUMENT' && /registration token|token/i.test(e.message ?? '');
}

/**
 * Una sola palabra que explica por qué Firebase rechazó un envío (sin datos privados), para el registro y para la prueba:
 * primero el código propio de FCM (UNREGISTERED, SENDER_ID_MISMATCH…), luego la razón de Google (SERVICE_DISABLED…),
 * luego el estado (PERMISSION_DENIED…) y, si no hay nada, HTTP_<número>.
 */
export function codigoDeErrorFcm(status: number, cuerpo: unknown): string {
  const e = (cuerpo as { error?: { status?: unknown; details?: { errorCode?: unknown; reason?: unknown }[] } } | null)?.error;
  const detalles = Array.isArray(e?.details) ? e.details : [];
  const candidatos = [
    detalles.find((d) => typeof d?.errorCode === 'string')?.errorCode,
    detalles.find((d) => typeof d?.reason === 'string')?.reason,
    e?.status,
  ];
  for (const c of candidatos) if (typeof c === 'string' && /^[A-Z][A-Z0-9_]{2,40}$/.test(c)) return c;
  return `HTTP_${status}`;
}

/** Los fallos que suelen pasar solos: se vuelve a intentar una vez. */
export function esReintentable(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

/** Parte una lista en grupos del mismo tamaño (para no mandar todo al mismo tiempo). */
export function repartir<T>(lista: T[], n: number): T[][] {
  const r: T[][] = [];
  for (let i = 0; i < lista.length; i += Math.max(1, n)) r.push(lista.slice(i, i + Math.max(1, n)));
  return r;
}

export const TIPOS_VALIDOS = new Set(['mensaje', 'pedido', 'aviso', 'producto']);
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** El aviso de prueba («Avisos al teléfono» → «Mandarme un aviso de prueba»): solo se manda al teléfono de quien lo pide. */
export const TIPO_PRUEBA = 'prueba';

export const AVISO_DE_PRUEBA: AvisoParaEnviar = {
  titulo: 'Mercaboot',
  cuerpo: '¡Funciona! Así te va a llegar cada aviso.',
  ruta: '/',
  // El canal «Mensajes» es el que salta arriba de la pantalla y suena: la prueba tiene que verse.
  canal: 'mensajes',
  tipo: TIPO_PRUEBA,
};

export interface Peticion {
  tipo: string;
  id: string;
  /** Solo en la prueba: el código del teléfono que pide el aviso. */
  token?: string;
}

/** Revisa lo que manda la app: {tipo, id} o, para la prueba, {tipo: 'prueba', token}. */
export function leerPeticion(bruto: unknown): Peticion | null {
  const o = bruto as { tipo?: unknown; id?: unknown; token?: unknown } | null;
  if (!o || typeof o.tipo !== 'string') return null;
  if (o.tipo === TIPO_PRUEBA) {
    const t = typeof o.token === 'string' ? o.token.trim() : '';
    return t.length >= 20 && t.length <= 1000 && !/\s/.test(t) ? { tipo: TIPO_PRUEBA, id: '', token: t } : null;
  }
  if (typeof o.id !== 'string') return null;
  if (!TIPOS_VALIDOS.has(o.tipo) || !UUID.test(o.id)) return null;
  return { tipo: o.tipo, id: o.id.toLowerCase() };
}
