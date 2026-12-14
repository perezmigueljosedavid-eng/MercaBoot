/**
 * Lógica pura de los avisos al teléfono: no usa Android, ni Supabase, ni pantallas. Por eso se puede probar con Node
 * (carpeta `pruebas/`) sin armar la APK.
 *
 * Aquí está:
 *  · qué pantallas puede abrir un aviso (solo las de la app, nunca direcciones de afuera);
 *  · cómo entender lo que contesta el servidor cuando la persona toca «Mandarme un aviso de prueba»;
 *  · qué se le dice a la persona en cada caso, en palabras sencillas.
 *
 * Autor: José David Pérez Miguel
 */

/** Solo se abren pantallas conocidas de la app (nunca direcciones de afuera). */
export function rutaDeAviso(ruta: unknown): string | null {
  if (typeof ruta !== 'string') return null;
  return /^\/(chat-cliente|chat-negocio|pedido|negocio)\/[A-Za-z0-9_-]{1,80}$/.test(ruta) ? ruta : null;
}

/** ¿El servidor dijo que todavía no puede mandar avisos (falta la llave de Firebase o no sirve)? Entonces no se insiste un rato. */
export function servidorNoListo(motivo: unknown): boolean {
  return motivo === 'sin_firebase' || motivo === 'llave_invalida';
}

/* ───────── el aviso de prueba ───────── */

/** Dónde se atoró (o si todo salió bien) al mandar el aviso de prueba. */
export type ResultadoPrueba =
  | { estado: 'enviado' }
  // — versión web: el aviso se mostró aquí mismo, en el navegador —
  | { estado: 'web-mostrado' }
  // — se atoró en este teléfono —
  | { estado: 'no-disponible' }
  | { estado: 'sin-permiso' }
  | { estado: 'sin-codigo' }
  | { estado: 'sin-registro' }
  // — se atoró en el servidor o en Firebase —
  | { estado: 'servidor-sin-llave' }
  | { estado: 'llave-invalida' }
  | { estado: 'telefono-no-registrado' }
  | { estado: 'telefono-invalido' }
  | { estado: 'firebase-rechazo'; codigo: string }
  // — otros —
  | { estado: 'limite' }
  | { estado: 'sin-sesion' }
  | { estado: 'sin-internet' }
  | { estado: 'error' };

/** Lo que contestó la función «enviar-notificacion»: el número HTTP (null si no hubo conexión) y su cuerpo. */
export interface RespuestaDelServidor {
  status: number | null;
  cuerpo: unknown;
}

export function interpretarPrueba(r: RespuestaDelServidor): ResultadoPrueba {
  if (r.status === null) return { estado: 'sin-internet' };
  const c = (r.cuerpo && typeof r.cuerpo === 'object' ? r.cuerpo : {}) as {
    ok?: unknown;
    enviado?: unknown;
    quitados?: unknown;
    motivo?: unknown;
    detalle?: unknown;
    codigo?: unknown;
  };
  if (r.status === 401) return { estado: 'sin-sesion' };
  if (r.status === 429) return { estado: 'limite' };
  if (r.status === 503 && c.codigo === 'firebase_no_disponible') return { estado: 'llave-invalida' };
  if (r.status !== 200 || c.ok !== true) return { estado: 'error' };

  if (c.motivo === 'sin_firebase') return { estado: 'servidor-sin-llave' };
  if (c.motivo === 'llave_invalida') return { estado: 'llave-invalida' };
  if (c.motivo === 'sin_dispositivos') return { estado: 'telefono-no-registrado' };
  if (c.motivo === 'telefono_invalido') return { estado: 'telefono-invalido' };
  if (c.motivo === 'firebase_rechazo') {
    const codigo = typeof c.detalle === 'string' && /^[A-Z][A-Z0-9_]{2,40}$/.test(c.detalle) ? c.detalle : 'DESCONOCIDO';
    return { estado: 'firebase-rechazo', codigo };
  }
  if (typeof c.enviado === 'number' && c.enviado > 0) return { estado: 'enviado' };
  return { estado: 'error' };
}

/** Si el servidor no está listo, se muestra un aviso de ejemplo hecho en el propio teléfono para que la persona vea cómo se ve. */
export function debeMostrarEjemplo(r: ResultadoPrueba): boolean {
  return r.estado === 'servidor-sin-llave' || r.estado === 'llave-invalida';
}

export interface MensajeDePrueba {
  tono: 'ok' | 'aviso' | 'error';
  titulo: string;
  texto: string;
  /** Se ofrece el botón para abrir los ajustes del teléfono. */
  ajustes?: boolean;
}

/** Qué pasó con Firebase, según la palabra que contestó. */
const EXPLICA_FIREBASE: Record<string, string> = {
  SERVICE_DISABLED:
    'La «Firebase Cloud Messaging API» está apagada en el proyecto de Google. Actívala en la consola de Google Cloud (Biblioteca de APIs) y prueba otra vez.',
  PERMISSION_DENIED:
    'La cuenta de servicio no tiene permiso para mandar avisos en ese proyecto. Genera la llave desde Configuración del proyecto → Cuentas de servicio, en el mismo proyecto de Firebase de la app.',
  SENDER_ID_MISMATCH:
    'El archivo google-services.json y la llave de la cuenta de servicio son de proyectos de Firebase distintos. Los dos tienen que ser del mismo proyecto.',
  UNAUTHENTICATED: 'Firebase no aceptó la llave. Genera una nueva y pégala otra vez en Supabase.',
  INVALID_ARGUMENT: 'Firebase no reconoció el código de este teléfono. Apaga y vuelve a prender el interruptor de arriba y prueba otra vez.',
  QUOTA_EXCEEDED: 'Se mandaron demasiados avisos en poco tiempo. Espera un rato y prueba otra vez.',
  UNAVAILABLE: 'Firebase está saturado en este momento. Prueba otra vez en un minuto.',
  INTERNAL: 'Firebase está saturado en este momento. Prueba otra vez en un minuto.',
  SIN_RESPUESTA: 'Firebase no contestó a tiempo. Prueba otra vez en un minuto.',
};

export function mensajeDePrueba(r: ResultadoPrueba): MensajeDePrueba {
  switch (r.estado) {
    case 'enviado':
      return {
        tono: 'ok',
        titulo: '¡Listo, te lo mandamos!',
        texto: 'Firebase aceptó el aviso. En unos segundos debe aparecer arriba de tu pantalla. Si trae el botón «Responder», escribe algo y envíalo: debe salir otro aviso que diga «¡Funciona!». Si no ves el aviso en un minuto, revisa la lista de abajo.',
      };
    case 'web-mostrado':
      return {
        tono: 'ok',
        titulo: '¡Listo, ya debe verse arriba!',
        texto: 'Te mostramos un aviso de este navegador. Si no lo ves, revisa que no tengas activado «No molestar» o el modo concentración del equipo.',
      };
    case 'no-disponible':
      return {
        tono: 'aviso',
        titulo: 'Esta versión todavía no trae los avisos',
        texto: 'Esta APK se armó sin el archivo de Firebase (google-services.json). Cuando se arme con él, aquí podrás probar los avisos.',
      };
    case 'sin-permiso':
      return {
        tono: 'error',
        titulo: 'Android tiene bloqueados los avisos',
        texto: 'Mientras el permiso esté bloqueado, ningún aviso se verá. Permítelos en los ajustes del teléfono y regresa aquí.',
        ajustes: true,
      };
    case 'sin-codigo':
      return {
        tono: 'error',
        titulo: 'Este teléfono no pudo conectarse con Firebase',
        texto:
          'Revisa que tengas internet y que el teléfono tenga Google Play. Si sigue igual, la APK se armó con un archivo de Firebase que no es el de este proyecto: hay que armarla otra vez con el archivo correcto.',
      };
    case 'sin-registro':
      return { tono: 'error', titulo: 'No pudimos guardar este teléfono', texto: 'Revisa tu internet e inténtalo otra vez.' };
    case 'servidor-sin-llave':
      return {
        tono: 'aviso',
        titulo: 'Falta un paso en el servidor',
        texto:
          'Tu app y tu teléfono ya están listos, pero a Supabase todavía le falta la llave de Firebase (el secreto FCM_SERVICE_ACCOUNT). Sin ella no puede mandar avisos. Te mostramos uno de ejemplo para que veas cómo se ve. La guía de activación (sección 4) dice cómo ponerla.',
      };
    case 'llave-invalida':
      return {
        tono: 'error',
        titulo: 'La llave de Firebase no sirve',
        texto:
          'En Supabase hay una llave guardada, pero Google no la aceptó. Tiene que ser el archivo JSON completo de la cuenta de servicio (no el google-services.json). Genera una nueva y pégala otra vez. Te mostramos un aviso de ejemplo para que veas cómo se ve.',
      };
    case 'telefono-no-registrado':
      return {
        tono: 'aviso',
        titulo: 'El servidor no conoce este teléfono',
        texto: 'Apaga y vuelve a prender «Recibir avisos en este teléfono» (arriba) y prueba otra vez.',
      };
    case 'telefono-invalido':
      return {
        tono: 'aviso',
        titulo: 'Firebase dice que este teléfono ya no sirve',
        texto: 'Lo quitamos de la lista. Apaga y vuelve a prender el interruptor de arriba para registrarlo de nuevo y prueba otra vez.',
      };
    case 'firebase-rechazo':
      return {
        tono: 'error',
        titulo: 'Firebase rechazó el aviso',
        texto: EXPLICA_FIREBASE[r.codigo] ?? `Firebase respondió «${r.codigo}». Si el problema sigue, mándale esa palabra a quien te ayuda con la app.`,
      };
    case 'limite':
      return { tono: 'aviso', titulo: 'Ya probaste muchas veces', texto: 'Se pueden hacer 12 pruebas por hora. Espera un rato y vuelve a intentar.' };
    case 'sin-sesion':
      return { tono: 'error', titulo: 'Tu sesión caducó', texto: 'Cierra sesión y vuelve a entrar.' };
    case 'sin-internet':
      return { tono: 'error', titulo: 'Sin conexión', texto: 'No pudimos hablar con el servidor. Revisa tu internet e inténtalo otra vez.' };
    default:
      return { tono: 'error', titulo: 'No se pudo mandar la prueba', texto: 'Inténtalo otra vez en un momento.' };
  }
}
