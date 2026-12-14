import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { interpretarPrueba, rutaDeAviso, servidorNoListo, type ResultadoPrueba } from './avisosLogica';
import { responderDesdeAviso } from './responderAviso';
import { ACCION_RESPONDER, CATEGORIA_MENSAJE, esRespuestaDeAviso, TAREA_DE_AVISOS } from './respuestaLogica';
import { alTocarAvisoWeb, mostrarAvisoWeb, pedirPermisoWeb, permisoWeb, prepararServiceWorker, soportaAvisosWeb } from './avisosWeb';
import { supabase } from './supabase';

/**
 * Avisos al teléfono (notificaciones): mensaje nuevo, pedido nuevo o cambiado, aviso de una tienda favorita.
 *
 * Cómo funciona: la app le pide permiso a la persona, obtiene el «código de este teléfono» de Firebase y lo guarda en la
 * base de datos (registrar_dispositivo). Cuando alguien escribe un mensaje, aparta un pedido o publica un aviso, su app
 * le dice a la función «enviar-notificacion» qué pasó; la función revisa que sea cierto y le manda el aviso al teléfono
 * de la otra persona por Firebase.
 *
 * Todo esto queda DORMIDO si el APK se armó sin el archivo «google-services.json» (Firebase): `avisosDisponibles()` es
 * falso, no se pide ningún permiso y la app funciona igual que sin avisos.
 *
 * En la versión web (navegador de la computadora o del iPhone) los avisos son los del navegador: se pide el permiso con el
 * interruptor de Perfil → Avisos, y la app avisa mientras la página esté abierta (ver avisosWeb.ts y ui/AvisosWeb.tsx). Quien
 * escribe desde la web también le avisa a la otra persona por el servidor, así que su celular de Android recibe el aviso.
 *
 * Nada de aquí puede tumbar la app: el módulo de avisos se carga solo cuando hace falta y cada paso va en try/catch.
 * Autor: José David Pérez Miguel
 */

type Modulo = typeof import('expo-notifications');

const CLAVE_LOCAL = 'mercaboot:v3:avisos-telefono';

const esWeb = Platform.OS === 'web';

/** ¿Estamos en la versión web? (Ahí los avisos son del navegador y solo llegan con la página abierta.) */
export const avisosSonDelNavegador = esWeb;

/**
 * ¿Hay avisos en este equipo? En el APK de Android: solo si se armó con google-services.json. En la web: si el navegador sabe
 * mostrarlos (el iPhone, solo con la app añadida a la pantalla de inicio).
 */
export function avisosDisponibles(): boolean {
  if (esWeb) return soportaAvisosWeb();
  if (Platform.OS !== 'android') return false;
  const extra = Constants.expoConfig?.extra as { avisosTelefono?: unknown } | undefined;
  return extra?.avisosTelefono === true;
}

let modulo: Modulo | null | undefined;
function notificaciones(): Modulo | null {
  if (esWeb || !avisosDisponibles()) return null;
  if (modulo !== undefined) return modulo;
  try {
    // Se carga aquí y no arriba para que, si algo falla con el módulo, la app siga abriendo.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    modulo = require('expo-notifications') as Modulo;
  } catch {
    modulo = null;
  }
  return modulo;
}

/* ───────── lo que se guarda en este teléfono ───────── */

export interface EstadoLocal {
  /** La persona quiere recibir avisos en este teléfono. */
  activo: boolean;
  /** Ya se le preguntó (para no insistir). */
  preguntado: boolean;
  /** Ya se le pidió el permiso solo, al entrar (una vez por teléfono; no se repite aunque diga que no). */
  preguntadoAuto?: boolean;
  /** El último código de este teléfono que se mandó a la base de datos. */
  token?: string;
}

const POR_OMISION: EstadoLocal = { activo: false, preguntado: false };

export async function leerLocal(): Promise<EstadoLocal> {
  try {
    const bruto = await AsyncStorage.getItem(CLAVE_LOCAL);
    if (!bruto) return { ...POR_OMISION };
    const j = JSON.parse(bruto) as Partial<EstadoLocal>;
    return { activo: j.activo === true, preguntado: j.preguntado === true, preguntadoAuto: j.preguntadoAuto === true, token: typeof j.token === 'string' ? j.token : undefined };
  } catch {
    return { ...POR_OMISION };
  }
}

async function guardarLocal(cambio: Partial<EstadoLocal>): Promise<EstadoLocal> {
  const nuevo = { ...(await leerLocal()), ...cambio };
  try {
    await AsyncStorage.setItem(CLAVE_LOCAL, JSON.stringify(nuevo));
  } catch {
    // sin guardarse, solo se vuelve a preguntar la próxima vez
  }
  return nuevo;
}

export const marcarPreguntado = () => guardarLocal({ preguntado: true, preguntadoAuto: true });

/* ───────── pantalla en la que está la persona (para no avisar de lo que ya está viendo) ───────── */

let rutaActual = '';
export const fijarRutaActual = (ruta: string) => {
  rutaActual = ruta;
};
/** La pantalla que está viendo la persona ahora (para no avisarle de lo que ya está mirando). */
export const rutaQueSeVe = () => rutaActual;

export { rutaDeAviso };

/* ───────── preparar el módulo (una sola vez) ───────── */

let preparacion: Promise<void> | null = null;

/**
 * Canales de Android y qué hacer cuando llega un aviso con la app abierta. Se prepara una sola vez y TODOS los que lo piden
 * esperan a la misma preparación: así el permiso (Android 13 o más nuevo) nunca se pide antes de que existan los canales,
 * aunque otra parte de la app ya hubiera empezado a prepararlos.
 */
function configurar(N: Modulo): Promise<void> {
  if (!preparacion) preparacion = prepararModulo(N);
  return preparacion;
}

async function prepararModulo(N: Modulo): Promise<void> {
  try {
    N.setNotificationHandler({
      handleNotification: async (n) => {
        const ruta = (n.request.content.data as { ruta?: unknown } | null)?.ruta;
        // Con la app abierta el aviso también salta arriba y suena (en Android, con «shouldPlaySound» apagado el aviso no
        // salta: solo quedaba en la lista). Solo se calla si la persona ya está viendo esa misma pantalla.
        const yaLoVe = typeof ruta === 'string' && ruta.length > 1 && rutaActual.startsWith(ruta);
        return { shouldShowBanner: !yaLoVe, shouldShowList: !yaLoVe, shouldPlaySound: !yaLoVe, shouldSetBadge: false };
      },
    });
  } catch {
    // sin esto, Android decide solo cómo mostrar los avisos con la app abierta
  }
  // Los canales tienen que existir antes de pedir el permiso (Android 13 o más nuevo). Cada uno va por separado: si uno falla,
  // se crean los demás (y, si ninguno se pudo, los avisos llegan por el canal general).
  try {
    await Promise.allSettled([
      N.setNotificationChannelAsync('mensajes', { name: 'Mensajes', importance: N.AndroidImportance.HIGH, vibrationPattern: [0, 200, 150, 200] }),
      N.setNotificationChannelAsync('pedidos', { name: 'Pedidos', importance: N.AndroidImportance.HIGH, vibrationPattern: [0, 250, 150, 250] }),
      N.setNotificationChannelAsync('avisos', { name: 'Avisos de tus tiendas', importance: N.AndroidImportance.DEFAULT }),
    ]);
  } catch {
    // Android no dejó crear los canales
  }
  // El botón «Responder» de los avisos de mensaje (Android deja escribir ahí mismo, sin abrir la app) y la tarea que manda lo que
  // se escribió cuando la app está cerrada. Si algo de esto falla, los avisos salen igual, solo que sin el botón.
  try {
    await N.setNotificationCategoryAsync(CATEGORIA_MENSAJE, [
      {
        identifier: ACCION_RESPONDER,
        buttonTitle: 'Responder',
        textInput: { submitButtonTitle: 'Enviar', placeholder: 'Escribe tu respuesta' },
        options: { opensAppToForeground: false },
      },
    ]);
  } catch {
    // sin el botón «Responder»
  }
  try {
    await N.registerTaskAsync(TAREA_DE_AVISOS);
  } catch {
    // sin la tarea, «Responder» solo funciona con la app abierta
  }
}

/* ───────── permiso y registro ───────── */

export type ResultadoActivar = 'ok' | 'no-disponible' | 'sin-permiso' | 'error';

/** El código de este teléfono (null si Firebase no está bien configurado en este APK). */
async function tokenDeEsteTelefono(N: Modulo): Promise<string | null> {
  try {
    const t = await N.getDevicePushTokenAsync();
    return typeof t.data === 'string' && t.data.length >= 20 ? t.data : null;
  } catch {
    return null;
  }
}

async function registrar(token: string): Promise<boolean> {
  try {
    const { error } = await supabase.rpc('registrar_dispositivo', { p_token: token, p_plataforma: 'android' });
    if (error) return false;
    await guardarLocal({ token });
    return true;
  } catch {
    return false;
  }
}

/** ¿Android ya dio el permiso de mostrar avisos? */
export async function permisoConcedido(): Promise<boolean | null> {
  if (esWeb) {
    const p = permisoWeb();
    return p === 'no-disponible' ? null : p === 'concedido';
  }
  const N = notificaciones();
  if (!N) return null;
  try {
    return (await N.getPermissionsAsync()).granted;
  } catch {
    return null;
  }
}

/** Pide el permiso (si hace falta), obtiene el código del teléfono y lo guarda en la base de datos. */
export async function activarAvisos(): Promise<ResultadoActivar> {
  if (esWeb) {
    // Tiene que llamarse al tocar un botón: el navegador no deja pedir el permiso solo.
    const p = await pedirPermisoWeb();
    if (p === 'no-disponible') return 'no-disponible';
    if (p !== 'concedido') {
      await guardarLocal({ preguntado: true });
      return 'sin-permiso';
    }
    void prepararServiceWorker();
    await guardarLocal({ activo: true, preguntado: true });
    return 'ok';
  }
  const N = notificaciones();
  if (!N) return 'no-disponible';
  try {
    await configurar(N);
    let permiso = await N.getPermissionsAsync();
    if (!permiso.granted) {
      if (!permiso.canAskAgain) return 'sin-permiso';
      permiso = await N.requestPermissionsAsync();
    }
    if (!permiso.granted) {
      await guardarLocal({ preguntado: true });
      return 'sin-permiso';
    }
    const token = await tokenDeEsteTelefono(N);
    if (!token) return 'error';
    if (!(await registrar(token))) return 'error';
    await guardarLocal({ activo: true, preguntado: true });
    return 'ok';
  } catch {
    return 'error';
  }
}

/** Apaga los avisos en este teléfono: la base de datos deja de mandarle avisos. */
export async function desactivarAvisos(): Promise<void> {
  const local = await leerLocal();
  await guardarLocal({ activo: false, preguntado: true, preguntadoAuto: true });
  if (local.token) {
    try {
      await supabase.rpc('quitar_dispositivo', { p_token: local.token });
    } catch {
      // si no hay internet, el teléfono seguirá en la lista hasta que Firebase diga que ya no existe
    }
  }
}

/** Al cerrar sesión: este teléfono deja de recibir los avisos de esa cuenta (sigue «activo» para quien entre después). */
export async function quitarDispositivoDeEstaCuenta(): Promise<void> {
  if (!avisosDisponibles()) return;
  const local = await leerLocal();
  if (!local.token) return;
  try {
    await Promise.race([supabase.rpc('quitar_dispositivo', { p_token: local.token }), new Promise((r) => setTimeout(r, 2500))]);
  } catch {
    // sin red: se queda registrado hasta que otra cuenta lo mueva
  }
}

/** Al iniciar sesión (o abrir la app): si la persona ya había activado los avisos, se vuelve a guardar el código. */
export async function registrarSiEstaActivo(): Promise<void> {
  if (esWeb) {
    // Web: no hay «código de teléfono»; solo se deja listo el service worker si ya había avisos prendidos.
    if (permisoWeb() === 'concedido' && (await leerLocal()).activo) void prepararServiceWorker();
    return;
  }
  const N = notificaciones();
  if (!N) return;
  const local = await leerLocal();
  if (!local.activo) return;
  try {
    await configurar(N);
    if (!(await N.getPermissionsAsync()).granted) return;
    const token = await tokenDeEsteTelefono(N);
    if (token) await registrar(token);
  } catch {
    // se intentará de nuevo la próxima vez
  }
}

/* ───────── al tocar un aviso ───────── */

let tocadoAntes = '';

function abrirDesde(respuesta: { actionIdentifier?: string; userText?: string; notification: { request: { identifier: string; content: { data?: unknown } } } } | null | undefined) {
  if (!respuesta) return;
  // El botón «Responder» no abre nada: se manda lo que se escribió (si la tarea de segundo plano ya lo mandó, no se repite).
  if (esRespuestaDeAviso(respuesta)) {
    void responderDesdeAviso(respuesta);
    return;
  }
  const id = respuesta.notification.request.identifier;
  if (id === tocadoAntes) return;
  tocadoAntes = id;
  const ruta = rutaDeAviso((respuesta.notification.request.content.data as { ruta?: unknown } | null)?.ruta);
  if (!ruta || ruta === rutaActual) return;
  try {
    router.push(ruta as never);
  } catch {
    // la pantalla todavía no estaba lista: no pasa nada, la persona abre la app normalmente
  }
}

/**
 * Deja escuchando los avisos mientras la sesión está abierta: al tocar un aviso se abre el chat o el pedido, y si Android
 * cambia el código del teléfono, se guarda el nuevo. Devuelve la función que deja de escuchar.
 */
export function escucharAvisos(): () => void {
  if (esWeb) {
    return alTocarAvisoWeb((ruta) => {
      const destino = rutaDeAviso(ruta);
      if (!destino || destino === rutaActual) return;
      try {
        router.push(destino as never);
      } catch {
        // la pantalla todavía no estaba lista: la persona abre la app normalmente
      }
    });
  }
  const N = notificaciones();
  if (!N) return () => {};
  const subs: { remove: () => void }[] = [];
  try {
    void configurar(N);
    subs.push(N.addNotificationResponseReceivedListener((r) => abrirDesde(r)));
    subs.push(
      N.addPushTokenListener((t) => {
        if (typeof t.data === 'string' && t.data.length >= 20) void leerLocal().then((l) => (l.activo ? registrar(t.data as string) : undefined));
      }),
    );
    // Si la app se abrió tocando un aviso (estaba cerrada), se abre esa pantalla
    void (async () => {
      try {
        const ultimo = await N.getLastNotificationResponseAsync();
        if (ultimo) {
          setTimeout(() => abrirDesde(ultimo), 400);
          await N.clearLastNotificationResponseAsync();
        }
      } catch {
        // sin esto, la persona abre la app normalmente
      }
    })();
  } catch {
    // sin avisos, pero la app sigue
  }
  return () => subs.forEach((s) => s.remove());
}

/* ───────── probar que el aviso sí llega ───────── */

/** Habla con «enviar-notificacion» y devuelve el número HTTP y el cuerpo (status null = no hubo conexión). */
async function pedirPrueba(token: string): Promise<{ status: number | null; cuerpo: unknown }> {
  try {
    const { data, error } = await supabase.functions.invoke('enviar-notificacion', { body: { tipo: 'prueba', token } });
    if (!error) return { status: 200, cuerpo: data };
    // Cuando el servidor contesta con error, supabase-js deja la respuesta completa en «context»
    const ctx = (error as { context?: { status?: unknown; json?: () => Promise<unknown> } }).context;
    if (ctx && typeof ctx.status === 'number' && typeof ctx.json === 'function') {
      const cuerpo = await ctx.json().catch(() => null);
      return { status: ctx.status, cuerpo };
    }
    return { status: null, cuerpo: null };
  } catch {
    return { status: null, cuerpo: null };
  }
}

/**
 * Manda un aviso de prueba a ESTE teléfono por el camino real (servidor → Firebase → teléfono) y dice en qué paso se atoró,
 * si se atoró. Solo llega al teléfono de quien lo pide.
 */
export async function probarAviso(): Promise<ResultadoPrueba> {
  if (esWeb) {
    if (!soportaAvisosWeb()) return { estado: 'no-disponible' };
    if (permisoWeb() !== 'concedido') return { estado: 'sin-permiso' };
    return (await mostrarAvisoWeb({ titulo: 'Mercaboot', cuerpo: 'Así se verá un aviso en este navegador.', ruta: '/', etiqueta: 'prueba' }))
      ? { estado: 'web-mostrado' }
      : { estado: 'error' };
  }
  const N = notificaciones();
  if (!N) return { estado: 'no-disponible' };
  try {
    await configurar(N);
    if (!(await N.getPermissionsAsync()).granted) return { estado: 'sin-permiso' };
    const token = await tokenDeEsteTelefono(N);
    if (!token) return { estado: 'sin-codigo' };
    if (!(await registrar(token))) return { estado: 'sin-registro' };
    return interpretarPrueba(await pedirPrueba(token));
  } catch {
    return { estado: 'error' };
  }
}

/** Un aviso de ejemplo hecho en este mismo teléfono (sin servidor): para ver cómo se ve y comprobar que Android sí los muestra. */
export async function mostrarAvisoDeEjemplo(): Promise<boolean> {
  if (esWeb) return mostrarAvisoWeb({ titulo: 'Mercaboot', cuerpo: 'Así se verá un aviso en este navegador.', ruta: '/', etiqueta: 'prueba' });
  const N = notificaciones();
  if (!N) return false;
  try {
    await configurar(N);
    if (!(await N.getPermissionsAsync()).granted) return false;
    await N.scheduleNotificationAsync({
      content: { title: 'Mercaboot', body: 'Así se verá un aviso en tu teléfono.', data: { ruta: '/' } },
      trigger: { channelId: 'mensajes' },
    });
    return true;
  } catch {
    return false;
  }
}

/* ───────── avisar a la otra persona ───────── */

let noAntesDe = 0;

/**
 * Le dice a la función «enviar-notificacion» que pasó algo (mensaje, pedido, aviso o producto que ya hay) para que avise a
 * quien corresponda. Nunca falla ni se espera: si no hay internet o Firebase no está activado, simplemente no pasa nada.
 */
export function puedeAvisarAlOtro(): boolean {
  // Desde la web también se le avisa a la otra persona (por ejemplo, a su celular de Android), aunque aquí no haya Firebase.
  return esWeb || avisosDisponibles();
}

export function avisarAlOtro(tipo: 'mensaje' | 'pedido' | 'aviso' | 'producto', id: string): void {
  if (!puedeAvisarAlOtro() || Date.now() < noAntesDe) return;
  void (async () => {
    try {
      const { data, error } = await supabase.functions.invoke('enviar-notificacion', { body: { tipo, id } });
      if (error) return;
      const motivo = (data as { motivo?: string } | null)?.motivo;
      // Si el servidor todavía no tiene la llave de Firebase (o no sirve), no se insiste durante unos minutos: así, en cuanto se
      // arregla, los avisos vuelven a salir sin esperar horas
      if (servidorNoListo(motivo)) noAntesDe = Date.now() + 10 * 60_000;
    } catch {
      // sin avisos esta vez
    }
  })();
}
