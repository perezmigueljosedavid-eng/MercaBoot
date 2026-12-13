import type { CambioPedido, EntregaPedido, EstadoPedido, LineaPedido, PagoPedido, Pedido, Producto, PropuestaLinea, RevisionPedido, SiFalta, TipoPropuesta } from '../data/tipos';
import type { Tono } from '../ui/theme';
import { esReferenciaDeTarjeta } from './pagos';

/**
 * Reglas y textos de los pedidos (carrito y apartado). Es código puro: no usa pantallas ni la nube.
 * Las reglas de verdad las revisa la base de datos; aquí solo se calcula lo que se muestra.
 */

/** Pedidos que todavía se están atendiendo. */
export const ESTADOS_ACTIVOS: EstadoPedido[] = ['pendiente', 'aceptado', 'listo'];
export const esActivo = (p: Pick<Pedido, 'estado'>) => ESTADOS_ACTIVOS.includes(p.estado);

/** Lo máximo que se puede pedir de un solo producto (igual que en la base de datos). */
export const MAX_POR_LINEA = 100;

/** Redondea a 2 decimales (así guarda el dinero y las cantidades la base de datos). */
export const redondear = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** 1250 → «$1,250» · 1250.5 → «$1,250.50» */
export function dinero(n: number): string {
  const r = redondear(n);
  const [entero, decimales] = Math.abs(r).toFixed(2).split('.');
  const miles = entero.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${r < 0 ? '-' : ''}$${miles}${decimales === '00' ? '' : `.${decimales}`}`;
}

/** 2 → «2» · 1.5 → «1.5» */
export const cantidadTexto = (n: number) => {
  const r = redondear(n);
  // Los medios se escriben como en el mercado: «½», «1 ½», «2 ½»…
  if (Math.abs(r % 1 - 0.5) < 1e-9) {
    const entero = Math.floor(r);
    return entero === 0 ? '½' : `${entero} ½`;
  }
  return String(r);
};

/** «2 kg», «1 ½ litro», «3 pieza» */
export const cantidadConUnidad = (n: number, unidad: string) => `${cantidadTexto(n)} ${unidad}`;

/** ¿La unidad se pide en medios aunque el comerciante no lo haya dicho? (kilos y litros sí) */
export const unidadConMedios = (unidad: string) => /^(kg|kilo|kilos|litro|litros|l|lt|medio kilo|1\/2 kilo|½ kilo|medio litro|1\/2 litro|½ litro)$/i.test(unidad.trim());

/**
 * De cuánto en cuánto sube o baja la cantidad en el carrito.
 * Manda lo que decidió el comerciante (`medios`); si no dijo nada, kilos y litros van de medio en medio y lo demás de uno en uno.
 */
export function pasoCantidad(unidad: string, medios?: boolean): number {
  if (medios != null) return medios ? 0.5 : 1;
  return unidadConMedios(unidad) ? 0.5 : 1;
}

/** Cuánto se puede pedir ahora de un producto: sus existencias menos lo que otros ya apartaron. */
export function disponibleParaPedir(p: Producto): number {
  if (!p.disponible) return 0;
  if (p.cantidad == null) return MAX_POR_LINEA;
  return Math.max(0, Math.min(MAX_POR_LINEA, redondear(p.cantidad - p.apartado)));
}

/** ¿Se puede poner en el carrito? (hay, tiene precio y queda algo sin apartar) */
export const sePuedePedir = (p: Producto) => p.precio != null && disponibleParaPedir(p) > 0;

/** Importe de una línea (igual que lo calcula la base de datos). */
export const importeLinea = (precio: number, cantidad: number) => redondear(precio * cantidad);

export interface Totales {
  subtotal: number;
  descuento: number;
  total: number;
}

/** Subtotal, descuento de cliente frecuente y total. */
export function totales(lineas: { precio: number; cantidad: number }[], descuentoPct: number): Totales {
  const subtotal = redondear(lineas.reduce((s, l) => s + importeLinea(l.precio, l.cantidad), 0));
  const descuento = redondear((subtotal * descuentoPct) / 100);
  return { subtotal, descuento, total: redondear(subtotal - descuento) };
}

/** Cómo se llama el estado de un pedido, según si se recoge o va a domicilio (y si espera que el cliente decida unos cambios). */
export function etiquetaEstado(
  p: Pick<Pedido, 'estado' | 'entrega'> & { revision?: RevisionPedido },
  quien?: 'cliente' | 'comerciante',
): { label: string; tono: Tono } {
  const domicilio = p.entrega === 'domicilio';
  if (p.revision === 'espera_cliente' && (p.estado === 'pendiente' || p.estado === 'aceptado')) {
    return { label: quien === 'comerciante' ? 'Esperando al cliente' : quien === 'cliente' ? 'Revisa los cambios' : 'Cambios por aprobar', tono: 'ambar' };
  }
  switch (p.estado) {
    case 'pendiente':
      return { label: 'Esperando respuesta', tono: 'ambar' };
    case 'aceptado':
      return { label: domicilio ? 'Aceptado' : 'Apartado', tono: 'verde' };
    case 'listo':
      return { label: domicilio ? 'En camino' : 'Listo para recoger', tono: 'verde' };
    case 'completado':
      return { label: domicilio ? 'Entregado' : 'Recogido', tono: 'gris' };
    case 'cancelado':
      return { label: 'Cancelado', tono: 'gris' };
    case 'vencido':
      return { label: 'Venció', tono: 'gris' };
    default:
      return { label: 'No se presentó', tono: 'gris' };
  }
}

/**
 * Cómo se paga, dicho para quien lo lee (el cliente paga; el comerciante cobra). Todo pago por adelantado se llama «transferencia»
 * en la base de datos; aquí se dice «tarjeta» cuando el cliente avisó que pagó con el link de pago del negocio, y «transferencia o
 * tarjeta» mientras el pedido espera el pago y el negocio ofrece las dos (`aceptaTarjeta`).
 */
export function textoPago(
  p: Pick<Pedido, 'pago' | 'pagoEstado' | 'entrega'> & { referenciaPago?: string },
  quien: 'cliente' | 'comerciante',
  aceptaTarjeta = false,
): string {
  if (p.pago === 'en_persona') {
    const donde = p.entrega === 'domicilio' ? 'al recibir' : 'al recoger';
    return quien === 'cliente' ? `Pagas en persona, ${donde}` : `Cobras en persona, ${donde}`;
  }
  const medio = esReferenciaDeTarjeta(p.referenciaPago) ? 'Tarjeta' : p.pagoEstado === 'por_pagar' && aceptaTarjeta ? 'Transferencia o tarjeta' : 'Transferencia';
  if (p.pagoEstado === 'confirmado') return `${medio} · pago confirmado`;
  if (p.pagoEstado === 'reportado') return `${medio} · ${quien === 'cliente' ? 'avisaste tu pago' : 'el cliente avisó su pago'}`;
  return `${medio} · falta pagar`;
}

/** «25 min», «1 h 05 min», «2 d 3 h» */
export function tiempoRestante(venceEn: number, ahora: number): string {
  const seg = Math.ceil((venceEn - ahora) / 1000);
  if (seg <= 0) return 'venciendo…';
  const min = Math.ceil(seg / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h < 24) return m ? `${h} h ${String(m).padStart(2, '0')} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d} d ${h % 24} h` : `${d} d`;
}

/** El tiempo que el negocio guarda un pedido, dicho en palabras: 30 → «30 minutos», 90 → «1 hora y media». */
export function minutosEnPalabras(min: number): string {
  if (min < 60) return `${min} minutos`;
  if (min === 60) return '1 hora';
  if (min % 60 === 30) return `${Math.floor(min / 60)} h 30 min`;
  if (min % 60 === 0) return `${min / 60} horas`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}

/** Tiempos de apartado que puede elegir un negocio (minutos). */
export const OPCIONES_APARTADO = [15, 30, 60, 120, 240, 480, 1440];

/* ───────── si falta algo: el pedido se revisa producto por producto y el cliente decide ───────── */

/** Cuánto tiempo tiene el cliente para decidir los cambios (igual que en la base de datos). */
export const MINUTOS_PARA_DECIDIR = 30;
/** Cuántas veces puede el negocio mandar cambios en un mismo pedido (igual que en la base de datos). */
export const MAX_REVISIONES = 3;

/** Lo que dice el carrito, para que se sepa que apartar no es lo mismo que tener todo confirmado. */
export const TEXTO_APARTADO_HASTA_CONFIRMAR = 'Tu pedido queda apartado hasta que el negocio confirme que sí tiene todo.';

/** Las cuatro respuestas que da el cliente (una sola vez, al apartar) a «¿qué hacemos si falta algo?». */
export const OPCIONES_SI_FALTA: { id: SiFalta; titulo: string; detalle: string }[] = [
  { id: 'avisame', titulo: 'Avísame', detalle: 'El negocio te dice qué falta y tú decides.' },
  { id: 'parecido', titulo: 'Algo parecido', detalle: 'Te lo cambian por algo parecido; si saliera más caro, te preguntan.' },
  { id: 'quitar', titulo: 'Quitarlo', detalle: 'Siguen sin ese producto y pagas solo lo que sí hay.' },
  { id: 'cancelar', titulo: 'Cancelar todo', detalle: 'Si falta algo, se cancela el pedido completo.' },
];

/** Lo que eligió el cliente, dicho para quien lo lee. */
/**
 * Lo que se le enseña al cliente en la ventana «¿Enviar tu pedido?» justo antes de apartar: un renglón por cosa importante, para
 * que revise a dónde va, cuánto es y cómo se paga antes de mandarlo (un pedido enviado le llega al negocio al instante).
 */
export function resumenParaApartar(d: {
  negocio: string;
  productos: number;
  total: number;
  entrega: EntregaPedido;
  direccion: string;
  pago: PagoPedido;
  aceptaTarjeta: boolean;
  siFalta: SiFalta;
  apartado: string;
}): string[] {
  const dir = d.direccion.trim().replace(/\s+/g, ' ');
  return [
    `${d.productos} ${d.productos === 1 ? 'producto' : 'productos'} de «${d.negocio}» · Total ${dinero(d.total)}`,
    d.entrega === 'domicilio' ? `Te lo llevan a: ${dir || '(falta la dirección)'}` : 'Lo recoges en el negocio.',
    textoPago({ pago: d.pago, pagoEstado: 'por_pagar', entrega: d.entrega }, 'cliente', d.aceptaTarjeta) + '.',
    textoSiFalta(d.siFalta, 'cliente'),
    `Queda apartado por ${d.apartado} hasta que el negocio lo acepte.`,
  ];
}

export function textoSiFalta(s: SiFalta, quien: 'cliente' | 'comerciante'): string {
  if (quien === 'cliente') {
    switch (s) {
      case 'parecido':
        return 'Si falta algo, te lo cambian por algo parecido (si sale más caro, te preguntan).';
      case 'quitar':
        return 'Si falta algo, lo quitan y pagas solo lo que sí hay.';
      case 'cancelar':
        return 'Si falta algo, se cancela todo el pedido.';
      default:
        return 'Si falta algo, el negocio te avisa y tú decides.';
    }
  }
  switch (s) {
    case 'parecido':
      return 'Si falta algo, el cliente aceptó un cambio por algo parecido (si sale más caro, hay que preguntarle).';
    case 'quitar':
      return 'Si falta algo, el cliente aceptó que lo quites y cobres solo lo que sí hay.';
    case 'cancelar':
      return 'Si falta algo, el cliente pidió cancelar todo el pedido.';
    default:
      return 'Si falta algo, el cliente quiere que le avises y él decide.';
  }
}

/** Lo que decide el negocio para una línea del pedido. «hay» = no cambia nada. */
export type DecisionLinea =
  | { tipo: 'hay' }
  | { tipo: 'sin_existencia' }
  | { tipo: 'parcial'; cantidad: number }
  | { tipo: 'cambio'; productoId: string; nombre: string; unidad: string; precio: number; cantidad: number };

/** `todo` = se hacen todos los cambios; `solo_disponible` = los cambios por otro producto se rechazan (ese producto se quita). */
export type ModoCambios = 'todo' | 'solo_disponible';

/** La propuesta que ya está guardada en una línea, como decisión. */
export function decisionDePropuesta(p: PropuestaLinea | undefined): DecisionLinea {
  if (!p) return { tipo: 'hay' };
  if (p.tipo === 'sin_existencia') return { tipo: 'sin_existencia' };
  if (p.tipo === 'parcial') return { tipo: 'parcial', cantidad: p.cantidad ?? 0 };
  return { tipo: 'cambio', productoId: p.productoId ?? '', nombre: p.nombre ?? '', unidad: p.unidad ?? '', precio: p.precio ?? 0, cantidad: p.cantidad ?? 0 };
}

export interface LineaResultante {
  nombre: string;
  unidad: string;
  precio: number;
  cantidad: number;
  importe: number;
  /** La línea desaparece del pedido. */
  quitada: boolean;
}

/** Cómo queda una línea después de la decisión del negocio. */
export function lineaResultante(l: Pick<LineaPedido, 'nombre' | 'unidad' | 'precio' | 'cantidad'>, d: DecisionLinea | undefined, modo: ModoCambios = 'todo'): LineaResultante {
  if (d?.tipo === 'sin_existencia' || (d?.tipo === 'cambio' && modo === 'solo_disponible')) {
    return { nombre: l.nombre, unidad: l.unidad, precio: l.precio, cantidad: 0, importe: 0, quitada: true };
  }
  if (d?.tipo === 'parcial') return { nombre: l.nombre, unidad: l.unidad, precio: l.precio, cantidad: d.cantidad, importe: importeLinea(l.precio, d.cantidad), quitada: false };
  if (d?.tipo === 'cambio') return { nombre: d.nombre, unidad: d.unidad, precio: d.precio, cantidad: d.cantidad, importe: importeLinea(d.precio, d.cantidad), quitada: false };
  return { nombre: l.nombre, unidad: l.unidad, precio: l.precio, cantidad: l.cantidad, importe: importeLinea(l.precio, l.cantidad), quitada: false };
}

/** Los totales del pedido si se hicieran los cambios (con el mismo descuento de cliente frecuente que ya tenía). */
export function totalesDeRevision(
  lineas: Pick<LineaPedido, 'id' | 'nombre' | 'unidad' | 'precio' | 'cantidad'>[],
  decisiones: Record<string, DecisionLinea | undefined>,
  descuentoPct: number,
  modo: ModoCambios = 'todo',
): Totales & { quedan: number } {
  const quedan = lineas.map((l) => lineaResultante(l, decisiones[l.id], modo)).filter((r) => !r.quitada);
  const subtotal = redondear(quedan.reduce((s, r) => s + r.importe, 0));
  const descuento = redondear((subtotal * descuentoPct) / 100);
  return { subtotal, descuento, total: redondear(subtotal - descuento), quedan: quedan.length };
}

export interface CambioParaEnviar {
  linea: string;
  tipo: TipoPropuesta;
  cantidad?: number;
  productoId?: string;
}

/** Solo las líneas que cambian, listas para mandarse a la base de datos. */
export function cambiosParaEnviar(decisiones: Record<string, DecisionLinea | undefined>): CambioParaEnviar[] {
  const out: CambioParaEnviar[] = [];
  for (const [linea, d] of Object.entries(decisiones)) {
    if (!d || d.tipo === 'hay') continue;
    if (d.tipo === 'sin_existencia') out.push({ linea, tipo: 'sin_existencia' });
    else if (d.tipo === 'parcial') out.push({ linea, tipo: 'parcial', cantidad: redondear(d.cantidad) });
    else out.push({ linea, tipo: 'cambio', productoId: d.productoId, cantidad: redondear(d.cantidad) });
  }
  return out;
}

/** Qué va a pasar cuando el negocio mande los cambios (la base de datos hace lo mismo y es la que decide). */
export type ResultadoRevision = 'sin_cambios' | 'cancela_vacio' | 'cancela_cliente' | 'aplica_solo' | 'espera_cliente';

export function resultadoDeRevision(
  siFalta: SiFalta,
  lineas: Pick<LineaPedido, 'id' | 'precio' | 'cantidad'>[],
  decisiones: Record<string, DecisionLinea | undefined>,
): ResultadoRevision {
  const cambios = lineas.filter((l) => decisiones[l.id] && decisiones[l.id]?.tipo !== 'hay');
  if (cambios.length === 0) return 'sin_cambios';
  const quedan = lineas.filter((l) => decisiones[l.id]?.tipo !== 'sin_existencia').length;
  if (quedan === 0) return 'cancela_vacio';
  if (siFalta === 'cancelar') return 'cancela_cliente';
  const soloQuitar = cambios.every((l) => decisiones[l.id]?.tipo !== 'cambio');
  const soloBaratos = cambios.every((l) => {
    const d = decisiones[l.id];
    return d?.tipo === 'cambio' && importeLinea(d.precio, d.cantidad) <= importeLinea(l.precio, l.cantidad);
  });
  if ((siFalta === 'quitar' && soloQuitar) || (siFalta === 'parecido' && soloBaratos)) return 'aplica_solo';
  return 'espera_cliente';
}

/** Lo que va debajo de un producto mientras el cliente decide: «Ya no hay», «Solo hay 1 kg»… (`null` si no cambia). */
export function textoPropuesta(l: Pick<LineaPedido, 'unidad' | 'propuesta'>): string | null {
  const p = l.propuesta;
  if (!p) return null;
  if (p.tipo === 'sin_existencia') return 'Ya no hay';
  if (p.tipo === 'parcial') return `Solo hay ${cantidadConUnidad(p.cantidad ?? 0, l.unidad)}`;
  return `Lo cambian por ${p.nombre ?? 'otro producto'}: ${cantidadConUnidad(p.cantidad ?? 0, p.unidad ?? '')} × ${dinero(p.precio ?? 0)}`;
}

/** Un cambio que ya se hizo, en una línea para el historial del pedido. */
export function textoCambio(c: CambioPedido): string {
  if (c.tipo === 'parcial') return `${c.nombre}: solo hay ${cantidadTexto(c.despues ?? 0)} (pediste ${cantidadTexto(c.antes)})`;
  if (c.tipo === 'cambio') return `${c.nombre} → ${c.porNombre ?? 'otro producto'} (${cantidadConUnidad(c.porCantidad ?? 0, c.porUnidad ?? '')} a ${dinero(c.porPrecio ?? 0)})`;
  return `${c.nombre}: ya no hay`;
}

/** ¿El pedido espera que el cliente decida unos cambios? */
export const esperaAlCliente = (p: Pick<Pedido, 'estado' | 'revision'>) => p.revision === 'espera_cliente' && (p.estado === 'pendiente' || p.estado === 'aceptado');

/** ¿Todavía se pueden mandar cambios? (el pedido sigue sin estar listo, nadie está decidiendo y no se pasó de las revisiones) */
export const sePuedeRevisar = (p: Pick<Pedido, 'estado' | 'revision' | 'revisiones'>) => (p.estado === 'pendiente' || p.estado === 'aceptado') && p.revision === 'ninguna' && p.revisiones < MAX_REVISIONES;

const primerNombre = (n: string) => n.trim().split(/\s+/)[0] || 'Un cliente';

/**
 * Aviso corto dentro de la app cuando algo cambia en un pedido de otra persona (o `null` si no hay nada que avisar).
 * `antes` es el pedido como se tenía; `ahora`, como llegó. Sin `antes` el pedido es nuevo.
 */
export function avisoDeCambio(antes: Pedido | undefined, ahora: Pedido, quien: 'cliente' | 'comerciante'): string | null {
  const respondio = !!antes && antes.revision === 'espera_cliente' && ahora.revision === 'ninguna';
  if (quien === 'comerciante') {
    if (!antes) return ahora.estado === 'pendiente' ? `🛒 Pedido nuevo ${ahora.codigo} de ${primerNombre(ahora.clienteNombre)}` : null;
    if (antes.pagoEstado !== 'reportado' && ahora.pagoEstado === 'reportado') return `💸 ${primerNombre(ahora.clienteNombre)} avisó su pago (${ahora.codigo})`;
    if (respondio && ahora.estado === 'cancelado') {
      return ahora.motivo?.startsWith('No alcanzaste')
        ? `⌛ ${ahora.codigo}: ${primerNombre(ahora.clienteNombre)} no alcanzó a responder y el pedido se canceló`
        : `${ahora.codigo}: ${primerNombre(ahora.clienteNombre)} canceló su pedido al ver los cambios`;
    }
    if (respondio && (ahora.estado === 'aceptado' || ahora.estado === 'pendiente')) return `✅ ${ahora.codigo}: ${primerNombre(ahora.clienteNombre)} respondió a los cambios`;
    if (antes.estado !== ahora.estado && ahora.estado === 'cancelado') return `${ahora.codigo}: ${primerNombre(ahora.clienteNombre)} canceló su pedido`;
    return null;
  }
  if (!antes) return null;
  if (antes.revision !== 'espera_cliente' && ahora.revision === 'espera_cliente') return `🔁 ${ahora.codigo}: el negocio cambió productos de tu pedido. Ábrelo y decide.`;
  if (ahora.cambios.length > antes.cambios.length && (ahora.estado === 'aceptado' || ahora.estado === 'pendiente')) {
    return `🔄 ${ahora.codigo}: el negocio ajustó tu pedido (total ${dinero(ahora.total)})`;
  }
  if (antes.estado !== ahora.estado) {
    switch (ahora.estado) {
      case 'aceptado':
        return `✅ ${ahora.codigo}: el negocio aceptó tu pedido`;
      case 'listo':
        return ahora.entrega === 'domicilio' ? `🛵 ${ahora.codigo}: tu pedido va en camino` : `🛍️ ${ahora.codigo}: tu pedido ya está listo para recoger`;
      case 'cancelado':
        if (ahora.motivo?.startsWith('Faltó algo')) return `${ahora.codigo}: faltó algo y, como pediste, se canceló el pedido`;
        if (ahora.motivo?.startsWith('Ya no quedó')) return `${ahora.codigo}: ya no quedó ningún producto y se canceló el pedido`;
        if (respondio && ahora.motivo?.startsWith('No alcanzaste')) return `⌛ ${ahora.codigo}: no alcanzaste a responder los cambios y se canceló el pedido`;
        return `${ahora.codigo}: el negocio canceló tu pedido`;
      case 'vencido':
        return `⏰ ${ahora.codigo}: se acabó el tiempo y se liberó tu pedido`;
      default:
        return null;
    }
  }
  if (antes.pagoEstado !== 'confirmado' && ahora.pagoEstado === 'confirmado') return `✅ ${ahora.codigo}: el negocio confirmó tu pago`;
  if (antes.pagoEstado === 'reportado' && ahora.pagoEstado === 'por_pagar') return `${ahora.codigo}: el negocio no encontró tu pago, revisa el chat`;
  return null;
}
