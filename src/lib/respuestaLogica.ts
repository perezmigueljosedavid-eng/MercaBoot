/**
 * Contestar un mensaje desde el aviso del teléfono (el botón «Responder» del aviso): la parte que NO depende de Android ni
 * de Supabase, para poder probarla con Node (`pruebas/responder-desde-aviso.test.mjs`).
 *
 * Cómo funciona: cuando llega un mensaje, el aviso trae un botón «Responder». Al tocarlo, Android deja escribir ahí mismo y,
 * al darle enviar, la app (aunque esté cerrada) manda el texto como mensaje en esa misma conversación. Esto sirve igual para
 * el comerciante que contesta a un cliente como para el cliente que contesta a un negocio.
 *
 * Lo que se decide aquí: qué trae la respuesta, a qué conversación va, y en qué orden se hace todo (sin repetir un envío, sin
 * quedarse callado si algo falla). Los pasos que tocan el teléfono o la base de datos se le pasan a `enviarRespuesta`.
 * Autor: José David Pérez Miguel
 */

/** El grupo de botones que llevan los avisos de mensaje (el servidor lo pone en `categoryId`). */
export const CATEGORIA_MENSAJE = 'mensaje';
/** El botón «Responder» de ese grupo. */
export const ACCION_RESPONDER = 'responder';
/** El nombre de la tarea que despierta la app para mandar la respuesta cuando estaba cerrada. */
export const TAREA_DE_AVISOS = 'mercaboot-respuesta-de-aviso';
/** El largo máximo de un mensaje (igual que en la base de datos). */
export const MAX_MENSAJE = 2000;

const ID_DE_CONVERSACION = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID_DE_NEGOCIO = /^[A-Za-z0-9_-]{1,80}$/;

/** El tipo de aviso que manda «Mandarme un aviso de prueba»: contestarlo no escribe en ningún chat, solo comprueba que todo funciona. */
export const TIPO_DE_PRUEBA = 'prueba';

/** Lo que se necesita para mandar la respuesta. */
export interface RespuestaDeAviso {
  /** El identificador del aviso en la bandeja (sirve para no mandar dos veces lo mismo y para quitarlo al terminar). */
  aviso: string;
  /** Lo que escribió la persona (ya sin espacios de más). */
  texto: string;
  /** La pantalla del chat que abría ese aviso. */
  ruta: string;
  /** Qué clase de aviso era («mensaje», o «prueba» si venía del botón de prueba). */
  tipo: string;
}

/** A qué conversación va la respuesta: a una que ya se conoce, o a la que la persona tiene con ese negocio. */
export type DestinoDeRespuesta = { tipo: 'conversacion'; id: string } | { tipo: 'negocio'; id: string };

const objeto = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' ? (v as Record<string, unknown>) : null);

/** ¿Esto es la respuesta de un aviso (el botón «Responder»)? Sirve para no abrir el chat cuando lo que se tocó fue el botón. */
export function esRespuestaDeAviso(carga: unknown): boolean {
  return objeto(carga)?.actionIdentifier === ACCION_RESPONDER;
}

/**
 * Lee lo que llegó de Android al tocar «Responder»: el texto escrito y el aviso al que se contestó. Devuelve `null` si no es
 * una respuesta, si no escribió nada o si falta algo (nunca falla).
 */
export function leerRespuesta(carga: unknown): RespuestaDeAviso | null {
  const c = objeto(carga);
  if (!c || c.actionIdentifier !== ACCION_RESPONDER) return null;
  const texto = typeof c.userText === 'string' ? c.userText.trim() : '';
  if (!texto) return null;
  const pedido = objeto(objeto(objeto(c.notification)?.request));
  const aviso = typeof pedido?.identifier === 'string' ? pedido.identifier : '';
  if (!aviso || aviso.length > 300) return null;
  const datos = objeto(objeto(pedido?.content)?.data);
  const ruta = typeof datos?.ruta === 'string' ? datos.ruta : '';
  const tipo = typeof datos?.tipo === 'string' ? datos.tipo : '';
  return { aviso, texto, ruta, tipo };
}

/** De la pantalla que abría el aviso, a qué conversación se contesta. `null` si no es un chat. */
export function destinoDeRespuesta(ruta: string): DestinoDeRespuesta | null {
  const m = /^\/(chat-cliente|chat-negocio)\/([^/]+)$/.exec(ruta);
  if (!m) return null;
  // Al comerciante le avisan con el número de la conversación; al cliente, con el del negocio.
  if (m[1] === 'chat-cliente') return ID_DE_CONVERSACION.test(m[2]) ? { tipo: 'conversacion', id: m[2].toLowerCase() } : null;
  return ID_DE_NEGOCIO.test(m[2]) ? { tipo: 'negocio', id: m[2] } : null;
}

/** Cómo terminó (para las pruebas y para saber si hay que avisarle algo a la persona). */
export type ResultadoRespuesta = 'enviada' | 'prueba' | 'repetida' | 'sin_sesion' | 'sin_chat' | 'muy_larga' | 'no_se_pudo';

/** Lo que hay que hacer en el teléfono y en la base de datos (se le pasa a `enviarRespuesta`). */
export interface PasosDeRespuesta {
  /** Quién es la persona con la sesión abierta (renueva la sesión si hacía falta). `null` si no hay sesión. */
  usuario(): Promise<string | null>;
  /** La conversación de esa persona con ese negocio, si ya existe. */
  conversacionConNegocio(negocio: string, usuario: string): Promise<string | null>;
  /** Guarda el mensaje; devuelve su número o `null` si la base de datos no lo aceptó. */
  guardar(conversacion: string, usuario: string, texto: string): Promise<string | null>;
  /** Le avisa al teléfono de la otra persona (no espera ni falla). */
  avisarAlOtro(mensaje: string): void;
  /** Marca este aviso como atendido. Devuelve `true` si ya se había atendido antes (así no se manda dos veces). */
  yaAtendido(aviso: string): Promise<boolean>;
  /** Quita el aviso de la bandeja (para que no se quede «enviando»). */
  quitarAviso(aviso: string): Promise<void>;
  /** Un aviso nuevo (por ejemplo, el que dice que no se pudo mandar; al tocarlo se abre la pantalla de `ruta`). */
  mostrarAviso(titulo: string, cuerpo: string, ruta: string): Promise<void>;
}

export const TEXTO_DEL_FALLO = {
  titulo: 'No se envió tu respuesta',
  cuerpo: 'Toca aquí para abrir el chat y escribirla de nuevo.',
  sinSesion: 'Abre Mercaboot, inicia sesión y escríbela en el chat.',
  larga: `Tu respuesta pasa de ${MAX_MENSAJE} letras. Toca aquí para acortarla en el chat.`,
} as const;

/** Lo que se contesta cuando la respuesta fue al aviso de prueba: sirve para ver que todo el camino funciona. */
export function avisoDeRespuestaDePrueba(texto: string): { titulo: string; cuerpo: string } {
  const corto = texto.length > 60 ? `${texto.slice(0, 59).trimEnd()}…` : texto;
  return { titulo: '¡Funciona!', cuerpo: `Recibimos tu respuesta («${corto}»). Así vas a contestar los mensajes desde el aviso.` };
}

/**
 * Manda la respuesta. Orden: primero se marca el aviso como atendido (para no mandar dos veces aunque Android avise dos veces),
 * luego se revisa todo y se guarda; al terminar bien, el aviso se quita; si algo falla, se quita y sale un aviso nuevo que
 * abre el chat (la persona nunca se queda sin saber si su respuesta salió).
 */
export async function enviarRespuesta(pasos: PasosDeRespuesta, r: RespuestaDeAviso): Promise<ResultadoRespuesta> {
  if (await pasos.yaAtendido(r.aviso)) return 'repetida';

  // La prueba no escribe en ningún chat: solo confirma que el botón, la tarea y la app se hablaron bien.
  if (r.tipo === TIPO_DE_PRUEBA) {
    await pasos.quitarAviso(r.aviso).catch(() => undefined);
    const a = avisoDeRespuestaDePrueba(r.texto);
    await pasos.mostrarAviso(a.titulo, a.cuerpo, '/').catch(() => undefined);
    return 'prueba';
  }

  const fallo = async (cuerpo: string, ruta: string, motivo: ResultadoRespuesta): Promise<ResultadoRespuesta> => {
    await pasos.quitarAviso(r.aviso).catch(() => undefined);
    await pasos.mostrarAviso(TEXTO_DEL_FALLO.titulo, cuerpo, ruta).catch(() => undefined);
    return motivo;
  };

  const destino = destinoDeRespuesta(r.ruta);
  if (!destino) return fallo(TEXTO_DEL_FALLO.cuerpo, '/', 'sin_chat');
  if (r.texto.length > MAX_MENSAJE) return fallo(TEXTO_DEL_FALLO.larga, r.ruta, 'muy_larga');

  try {
    const usuario = await pasos.usuario();
    if (!usuario) return fallo(TEXTO_DEL_FALLO.sinSesion, r.ruta, 'sin_sesion');
    const conversacion = destino.tipo === 'conversacion' ? destino.id : await pasos.conversacionConNegocio(destino.id, usuario);
    if (!conversacion) return fallo(TEXTO_DEL_FALLO.cuerpo, r.ruta, 'sin_chat');
    const mensaje = await pasos.guardar(conversacion, usuario, r.texto);
    if (!mensaje) return fallo(TEXTO_DEL_FALLO.cuerpo, r.ruta, 'no_se_pudo');
    pasos.avisarAlOtro(mensaje);
    await pasos.quitarAviso(r.aviso).catch(() => undefined);
    return 'enviada';
  } catch {
    return fallo(TEXTO_DEL_FALLO.cuerpo, r.ruta, 'no_se_pudo');
  }
}
