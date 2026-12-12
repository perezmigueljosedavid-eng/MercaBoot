import type { EmocionBoti, PoseBoti } from '../ui/Boti';
import type { SonidoBoti } from './boti';

/**
 * Lo que Boti nota a su alrededor y cómo lo vive: la hora del día, la pantalla donde está la persona, el carrito, los pedidos, los
 * mensajes, la señal… y qué le recomienda en cada caso. Aquí solo está la lógica (qué sentir, qué decir y cuándo); dibujarlo y
 * hacerlo sonar lo hace `src/ui/BotiEntorno.tsx`. No importa nada de react-native, por eso se prueba con Node (`pruebas/`).
 *
 * Autor: José David Pérez Miguel
 */

/* ───────── la hora del día ───────── */

export type Momento = 'madrugada' | 'manana' | 'mediodia' | 'tarde' | 'noche';

/** En qué parte del día estamos, según los minutos desde la medianoche (hora de Oaxaca). */
export function momentoDelDia(minutos: number): Momento {
  const h = (((minutos % 1440) + 1440) % 1440) / 60;
  if (h < 5) return 'madrugada';
  if (h < 11) return 'manana';
  if (h < 15) return 'mediodia';
  if (h < 19) return 'tarde';
  if (h < 22) return 'noche';
  return 'madrugada';
}

/* ───────── lo que Boti siente al llegar a cada pantalla ───────── */

export interface Reaccion {
  emocion: EmocionBoti;
  /** Con esta, suena este sonido en lugar del de la emoción. */
  sonido?: SonidoBoti;
}

/** Al llegar a cada pantalla, Boti reacciona un momento (una emoción y un sonidito). Las pantallas que no están, no hacen nada. */
export const ENTRADAS: Record<string, Reaccion> = {
  cliente: { emocion: 'alegre', sonido: 'tienda' },
  'cliente/buscar': { emocion: 'guino', sonido: 'burbuja' },
  'cliente/pedidos': { emocion: 'brinco', sonido: 'caja' },
  'cliente/chats': { emocion: 'alegre', sonido: 'mensaje' },
  'cliente/favoritos': { emocion: 'enamorado' },
  'cliente/perfil': { emocion: 'timido' },
  negocio: { emocion: 'estrellas', sonido: 'tienda' },
  carrito: { emocion: 'antojo', sonido: 'carrito' },
  'ideas-ia': { emocion: 'antojo' },
  novedades: { emocion: 'estrellas', sonido: 'oferta' },
  comerciante: { emocion: 'alegre', sonido: 'tienda' },
  'comerciante/productos': { emocion: 'brinco', sonido: 'campanita' },
  'comerciante/avisos': { emocion: 'estrellas', sonido: 'oferta' },
  'comerciante/pedidos': { emocion: 'brinco', sonido: 'caja' },
  'comerciante/chats': { emocion: 'alegre', sonido: 'mensaje' },
  'comerciante/perfil': { emocion: 'timido' },
  clientes: { emocion: 'enamorado' },
  'mis-resenas': { emocion: 'timido' },
};

export const reaccionDeEntrada = (clave: string): Reaccion | null => ENTRADAS[clave] ?? null;

/* ───────── lo que dice un aviso pasajero ───────── */

const PARECE_ERROR = /(no se pudo|no pudimos|no pude|error|sin conexión|sin internet|inténtalo|intenta de nuevo|ya no está|rechaz|no tienes|no encontramos)/i;
const PARECE_LOGRO = /^(¡)?(listo|guardado|guardada|publicado|publicada|agregado|agregada|enviado|enviada|gracias|hecho)/i;

/** Un aviso con mala noticia hace que Boti diga «ups»; uno con buena noticia, que suene una campanita. */
export function reaccionDeAviso(texto: string | null | undefined): Reaccion | null {
  const t = (texto ?? '').trim();
  if (!t) return null;
  if (PARECE_ERROR.test(t)) return { emocion: 'ups', sonido: 'ups' };
  if (PARECE_LOGRO.test(t)) return { emocion: 'alegre', sonido: 'campanita' };
  return null;
}

/* ───────── lo que cambia: carrito, pedidos, mensajes, señal ───────── */

/** Cuántos productos hay en total en el carrito. */
export const totalDelCarrito = (lineas: readonly { cantidad: number }[] | undefined | null): number =>
  (lineas ?? []).reduce((suma, l) => suma + (Number.isFinite(l.cantidad) ? Math.max(0, l.cantidad) : 0), 0);

/** ¿Se agregó algo al carrito? (`antes` en null = todavía no se sabía cómo estaba: no cuenta). */
export const seAgregoAlCarrito = (antes: number | null, ahora: number): boolean => antes !== null && ahora > antes;

export interface PedidoMin {
  id: string;
  estado: string;
}

export type EventoPedido = 'nuevo' | 'aceptado' | 'listo' | 'completado' | 'cancelado';

/** Qué hace Boti con cada cosa que le pasa a un pedido. */
export const REACCION_DE_PEDIDO: Record<EventoPedido, Reaccion> = {
  nuevo: { emocion: 'sorpresa', sonido: 'pedido' },
  listo: { emocion: 'celebra', sonido: 'pedido' },
  aceptado: { emocion: 'alegre', sonido: 'pedido' },
  completado: { emocion: 'enamorado', sonido: 'campanita' },
  cancelado: { emocion: 'triste', sonido: 'ups' },
};

/** Cuál se atiende primero si pasan varias a la vez. */
const ORDEN_EVENTOS: EventoPedido[] = ['nuevo', 'listo', 'cancelado', 'aceptado', 'completado'];

/** Las fotos de los pedidos se guardan como «id → estado» para compararlas después. */
export const fotoDePedidos = (pedidos: readonly PedidoMin[]): Record<string, string> => Object.fromEntries(pedidos.map((p) => [p.id, p.estado]));

/**
 * Compara cómo estaban los pedidos con cómo están ahora y dice qué pasó (lo más importante primero).
 * Con `antes` en null (todavía no se sabía) no pasa nada. Un pedido que aparece nuevo solo cuenta para el comerciante cuando
 * está pendiente: al cliente le importan los cambios de sus pedidos, no que aparezcan.
 */
export function eventosDePedidos(antes: Record<string, string> | null, ahora: readonly PedidoMin[], rol: 'cliente' | 'comerciante'): EventoPedido[] {
  if (!antes) return [];
  const vistos = new Set<EventoPedido>();
  for (const p of ahora) {
    const previo = antes[p.id];
    if (previo === undefined) {
      if (rol === 'comerciante' && p.estado === 'pendiente') vistos.add('nuevo');
      continue;
    }
    if (previo === p.estado) continue;
    if (p.estado === 'aceptado') vistos.add('aceptado');
    else if (p.estado === 'listo') vistos.add('listo');
    else if (p.estado === 'completado') vistos.add('completado');
    else if (p.estado === 'cancelado' || p.estado === 'vencido' || p.estado === 'no_se_presento') vistos.add('cancelado');
  }
  return ORDEN_EVENTOS.filter((e) => vistos.has(e));
}

export interface ConversacionMin {
  id: string;
  ultimoEn?: number;
  ultimoAutor?: string;
}

/** Cuándo fue el último mensaje de cada conversación (para compararlo después). */
export const fotoDeChats = (chats: readonly ConversacionMin[]): Record<string, number> => Object.fromEntries(chats.map((c) => [c.id, c.ultimoEn ?? 0]));

/** ¿Llegó un mensaje nuevo de otra persona desde la última vez? */
export function llegoMensaje(antes: Record<string, number> | null, ahora: readonly ConversacionMin[], miId: string): boolean {
  if (!antes) return false;
  return ahora.some((c) => (c.ultimoEn ?? 0) > (antes[c.id] ?? 0) && !!c.ultimoAutor && c.ultimoAutor !== miId);
}

export type CambioDeRed = 'se-fue' | 'volvio' | null;

/** La señal se fue o volvió (mientras «conecta» al abrir la app no cuenta). */
export function cambioDeRed(antes: string | null, ahora: string): CambioDeRed {
  if (antes === null || antes === ahora) return null;
  if (ahora === 'sin-internet') return 'se-fue';
  if (antes === 'sin-internet' && ahora !== 'conectando') return 'volvio';
  return null;
}

/* ───────── lo que Boti recomienda ───────── */

export interface AccionSugerida {
  texto: string;
  ruta: string;
}

export interface Sugerencia {
  id: string;
  texto: string;
  emocion: EmocionBoti;
  sonido?: SonidoBoti;
  pose?: PoseBoti;
  accion?: AccionSugerida;
  /** Mientras más alta, antes se dice. */
  prioridad: number;
  /** Cuánto esperar para volver a decirla (milisegundos). Sin valor: una sola vez mientras la app está abierta. */
  repetirMs?: number;
}

/** Lo que Boti sabe de la persona y de la app en este momento para recomendarle algo. */
export interface ContextoBoti {
  rol: 'cliente' | 'comerciante';
  /** La pantalla donde está (ver `claveDePantalla`). */
  clave: string;
  /** Minutos desde la medianoche, hora de Oaxaca. */
  minutos: number;
  /* quien compra */
  tiendasAbiertas: number;
  tieneUbicacion: boolean;
  carritoCuantos: number;
  carritoNegocio?: string;
  pedidoListo?: { id: string; negocio: string };
  /* quien vende */
  /** `undefined` = todavía no tiene negocio. */
  miNegocioAbierto?: boolean;
  /** El negocio se abre y se cierra solo con su horario. */
  miNegocioAuto?: boolean;
  pedidosNuevos: number;
  productosTotal: number;
  sinPrecio: number;
  sinDescripcion: number;
  /* los dos */
  chatsSinLeer: number;
}

const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

interface Saludo {
  texto: string;
  emocion: EmocionBoti;
  sonido: SonidoBoti;
  pose?: PoseBoti;
  accion?: AccionSugerida;
}

/** Cómo saluda Boti según la hora y según si la persona compra o vende. */
export function saludoDelMomento(momento: Momento, rol: 'cliente' | 'comerciante', miNegocioCerrado = false): Saludo {
  if (momento === 'madrugada') return { texto: 'Uf, ya es tarde… Descansa, que mañana también hay mandado.', emocion: 'bostezo', sonido: 'noche', pose: 'dormido' };
  if (rol === 'comerciante') {
    switch (momento) {
      case 'manana':
        return miNegocioCerrado
          ? { texto: '¡Buenos días! Abre tu negocio para que tus vecinos te vean desde temprano.', emocion: 'alegre', sonido: 'manana', pose: 'palma', accion: { texto: 'Abrir', ruta: '/comerciante' } }
          : { texto: '¡Buenos días! Que hoy se venda todo.', emocion: 'alegre', sonido: 'manana', pose: 'palma' };
      case 'mediodia':
        return { texto: 'Ya es hora de comer: revisa que tus productos estén al día.', emocion: 'brinco', sonido: 'tarde', pose: 'palma', accion: { texto: 'Mis productos', ruta: '/comerciante/productos' } };
      case 'tarde':
        return { texto: 'Buenas tardes. Un aviso de promoción trae clientes a esta hora.', emocion: 'guino', sonido: 'tarde', pose: 'megafono', accion: { texto: 'Publicar aviso', ruta: '/comerciante/avisos' } };
      default:
        return { texto: 'Buenas noches. Si ya cerraste, deja tu negocio en «Cerrado» para que nadie pida de más.', emocion: 'bostezo', sonido: 'noche', pose: 'saludo' };
    }
  }
  switch (momento) {
    case 'manana':
      return { texto: '¡Buenos días! ¿Ya desayunaste? Pídeme ideas y te digo dónde conseguir lo que necesitas.', emocion: 'alegre', sonido: 'manana', pose: 'cocina', accion: { texto: 'Pregúntame', ruta: '/ideas-ia' } };
    case 'mediodia':
      return { texto: 'Ya casi es hora de comer… ¿qué se te antoja hoy?', emocion: 'antojo', sonido: 'tarde', pose: 'cocina', accion: { texto: 'Ver ideas', ruta: '/ideas-ia' } };
    case 'tarde':
      return { texto: '¡Buenas tardes! A esta hora se antoja algo dulce o un cafecito.', emocion: 'guino', sonido: 'tarde', pose: 'lupa', accion: { texto: 'Buscar', ruta: '/cliente/buscar' } };
    default:
      return { texto: 'Buenas noches. ¿Ya sabes qué vas a cenar? Te ayudo a decidir.', emocion: 'guino', sonido: 'noche', pose: 'cocina', accion: { texto: 'Ver ideas', ruta: '/ideas-ia' } };
  }
}

/** Las pantallas del modo comerciante (donde sus recomendaciones tienen sentido). */
const esDeComerciante = (clave: string) => clave === 'comerciante' || clave.startsWith('comerciante/') || clave === 'clientes' || clave === 'mis-resenas';

/** Todo lo que Boti podría recomendar ahora, de más a menos importante. Cada una trae su propio «id» para no repetirla. */
export function sugerenciasPara(ctx: ContextoBoti): Sugerencia[] {
  const momento = momentoDelDia(ctx.minutos);
  const lista: Sugerencia[] = [];
  const aqui = (...claves: string[]) => claves.includes(ctx.clave);

  if (ctx.rol === 'cliente') {
    if (ctx.pedidoListo && !aqui('cliente/pedidos') && !ctx.clave.startsWith('pedido')) {
      lista.push({
        id: `pedido-listo:${ctx.pedidoListo.id}`,
        texto: `¡Tu pedido de ${ctx.pedidoListo.negocio} ya está listo! Pasa por él cuando puedas.`,
        emocion: 'celebra',
        sonido: 'pedido',
        pose: 'caja',
        accion: { texto: 'Ver pedido', ruta: `/pedido/${ctx.pedidoListo.id}` },
        prioridad: 100,
        repetirMs: 10 * 60_000,
      });
    }
    if (ctx.carritoCuantos > 0 && !aqui('carrito', 'negocio')) {
      const de = ctx.carritoNegocio ? ` de ${ctx.carritoNegocio}` : '';
      lista.push({
        id: 'carrito-pendiente',
        texto: `Tu carrito${de} tiene ${ctx.carritoCuantos} ${plural(ctx.carritoCuantos, 'producto', 'productos')}. ¿Lo apartamos?`,
        emocion: 'guino',
        sonido: 'carrito',
        pose: 'caja',
        accion: { texto: 'Ver carrito', ruta: '/carrito' },
        prioridad: 80,
        repetirMs: 20 * 60_000,
      });
    }
    if (ctx.chatsSinLeer > 0 && !aqui('cliente/chats')) {
      lista.push({
        id: 'chats-sin-leer',
        texto: `Tienes ${ctx.chatsSinLeer} ${plural(ctx.chatsSinLeer, 'chat con mensajes', 'chats con mensajes')} sin leer.`,
        emocion: 'sorpresa',
        sonido: 'mensaje',
        pose: 'saludo',
        accion: { texto: 'Ver chats', ruta: '/cliente/chats' },
        prioridad: 75,
        repetirMs: 15 * 60_000,
      });
    }
    if (aqui('cliente', 'cliente/buscar') && !ctx.tieneUbicacion) {
      lista.push({
        id: 'ubicacion',
        texto: 'Dime dónde estás y te enseño primero las tiendas más cercanas. Solo se usa en tu teléfono.',
        emocion: 'timido',
        pose: 'lupa',
        accion: { texto: 'Mi ubicación', ruta: '/cliente/perfil' },
        prioridad: 60,
      });
    }
    if (aqui('cliente') && ctx.tiendasAbiertas > 0) {
      lista.push({
        id: `abiertas:${momento}`,
        texto: `Ahora ${plural(ctx.tiendasAbiertas, 'hay 1 tienda abierta', `hay ${ctx.tiendasAbiertas} tiendas abiertas`)}. ¿Qué se te antoja?`,
        emocion: 'estrellas',
        sonido: 'tienda',
        pose: 'lupa',
        accion: { texto: 'Buscar', ruta: '/cliente/buscar' },
        prioridad: 50,
      });
    }
  } else {
    if (ctx.pedidosNuevos > 0 && !aqui('comerciante/pedidos')) {
      lista.push({
        id: 'pedidos-nuevos',
        texto: `Tienes ${ctx.pedidosNuevos} ${plural(ctx.pedidosNuevos, 'pedido nuevo esperando', 'pedidos nuevos esperando')} respuesta. Si no contestas a tiempo, se liberan solos.`,
        emocion: 'sorpresa',
        sonido: 'pedido',
        pose: 'caja',
        accion: { texto: 'Ver pedidos', ruta: '/comerciante/pedidos' },
        prioridad: 100,
        repetirMs: 5 * 60_000,
      });
    }
    if (ctx.chatsSinLeer > 0 && !aqui('comerciante/chats')) {
      lista.push({
        id: 'chats-sin-leer',
        texto: `Tienes ${ctx.chatsSinLeer} ${plural(ctx.chatsSinLeer, 'chat', 'chats')} sin leer. Contestar rápido ayuda a vender.`,
        emocion: 'sorpresa',
        sonido: 'mensaje',
        pose: 'saludo',
        accion: { texto: 'Ver chats', ruta: '/comerciante/chats' },
        prioridad: 85,
        repetirMs: 10 * 60_000,
      });
    }
    const horaDeTrabajo = ctx.minutos >= 8 * 60 && ctx.minutos < 20 * 60;
    if (ctx.miNegocioAbierto === false && !ctx.miNegocioAuto && horaDeTrabajo && esDeComerciante(ctx.clave)) {
      lista.push({
        id: 'abrir-negocio',
        texto: 'Tu negocio está cerrado. ¿Lo abres para que tus vecinos te encuentren?',
        emocion: 'timido',
        sonido: 'tienda',
        pose: 'palma',
        accion: aqui('comerciante') ? undefined : { texto: 'Abrir', ruta: '/comerciante' },
        prioridad: 90,
        repetirMs: 30 * 60_000,
      });
    }
    if (ctx.miNegocioAbierto !== undefined && esDeComerciante(ctx.clave) && ctx.productosTotal < 3) {
      lista.push({
        id: 'pocos-productos',
        texto: `${ctx.productosTotal === 0 ? 'Todavía no tienes productos' : `Solo tienes ${ctx.productosTotal} ${plural(ctx.productosTotal, 'producto', 'productos')}`}. Con 3 o más, tus vecinos te encuentran al buscar.`,
        emocion: 'guino',
        pose: 'palma',
        accion: aqui('comerciante/productos') ? undefined : { texto: 'Agregar', ruta: '/comerciante/productos' },
        prioridad: 55,
      });
    }
    if (ctx.sinPrecio > 0 && aqui('comerciante', 'comerciante/productos')) {
      lista.push({
        id: 'sin-precio',
        texto: `${ctx.sinPrecio} ${plural(ctx.sinPrecio, 'producto no tiene precio', 'productos no tienen precio')}. Con precio, más gente te pide.`,
        emocion: 'guino',
        pose: 'palma',
        accion: aqui('comerciante/productos') ? undefined : { texto: 'Revisar', ruta: '/comerciante/productos' },
        prioridad: 52,
        repetirMs: 60 * 60_000,
      });
    }
    if (ctx.sinDescripcion > 0 && ctx.productosTotal > 0 && aqui('comerciante/productos')) {
      lista.push({
        id: 'sin-descripcion',
        texto: `Agrégale una descripción a ${ctx.sinDescripcion} ${plural(ctx.sinDescripcion, 'producto', 'productos')}: al cliente le gusta saber qué compra.`,
        emocion: 'guino',
        pose: 'palma',
        prioridad: 45,
        repetirMs: 60 * 60_000,
      });
    }
  }

  // El saludo de la hora (una vez por cada parte del día).
  const s = saludoDelMomento(momento, ctx.rol, ctx.miNegocioAbierto === false && !ctx.miNegocioAuto);
  lista.push({ id: `saludo:${momento}`, texto: s.texto, emocion: s.emocion, sonido: s.sonido, pose: s.pose, accion: s.accion, prioridad: 40 });

  return lista.sort((a, b) => b.prioridad - a.prioridad);
}

/** La primera recomendación que todavía toca decir: no se dijo (o ya pasó el tiempo para repetirla). */
export function elegirSugerencia(candidatas: readonly Sugerencia[], dichas: Readonly<Record<string, number>>, ahora: number): Sugerencia | null {
  for (const c of candidatas) {
    const vez = dichas[c.id];
    if (vez === undefined) return c;
    if (c.repetirMs !== undefined && ahora - vez >= c.repetirMs) return c;
  }
  return null;
}

/* ───────── cuándo se puede hablar ───────── */

/** Reglas para no cansar a la persona: cuánto esperar entre una y otra cosa. */
export const ESPERAS = {
  /** Después de abrir la app (para que no se encime con la presentación de Boti). */
  alAbrirMs: 12_000,
  /** Después de llegar a una pantalla, para que primero la vea. */
  alLlegarMs: 3_000,
  /** Entre una recomendación y la siguiente. */
  entreGlobosMs: 70_000,
  /** Entre dos reacciones por cambiar de pantalla. */
  entreEntradasMs: 15_000,
  /** La misma pantalla no vuelve a hacer su reacción de llegada en este tiempo. */
  mismaEntradaMs: 4 * 60_000,
  /** Después de iniciar sesión no se reacciona a lo que llega de la nube por primera vez. */
  alEntrarMs: 8_000,
  /** Dos reacciones seguidas se juntan si llegan casi a la vez (por ejemplo un aviso y el carrito). */
  entreReaccionesMs: 500,
} as const;

/** ¿Toca dejar que Boti haga una reacción de llegada a esta pantalla? */
export function puedeReaccionarAlLlegar(clave: string, ahora: number, ultimaGeneral: number, porPantalla: Readonly<Record<string, number>>): boolean {
  if (!ENTRADAS[clave]) return false;
  if (ahora - ultimaGeneral < ESPERAS.entreEntradasMs) return false;
  const vez = porPantalla[clave];
  return vez === undefined || ahora - vez >= ESPERAS.mismaEntradaMs;
}
