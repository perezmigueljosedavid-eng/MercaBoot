import type {
  Aviso,
  CambioPedido,
  CategoriaProducto,
  ClienteFrecuente,
  Conversacion,
  EntregaPedido,
  Etiqueta,
  EstadoPago,
  EstadoPedido,
  LineaPedido,
  Mensaje,
  Negocio,
  PagoPedido,
  Pedido,
  Producto,
  PropuestaLinea,
  Resena,
  SiFalta,
  TipoAviso,
  TipoMensaje,
  TipoProducto,
  TipoPropuesta,
} from '../data/tipos';
import { leerSemana } from './horario';
import { estadoDeFila } from './rachaNegocio';

/**
 * Traducción entre las tablas de la nube (supabase/esquema.sql, con_guiones_bajos) y los tipos de la app,
 * y mensajes de error en español para lo que pueda salir mal.
 */

/* ───────── filas de la base de datos ───────── */

export interface FilaPerfil {
  id: string;
  nombre: string;
  correo: string;
  telefono: string;
  foto_uri: string | null;
}

export interface FilaNegocio {
  id: string;
  nombre: string;
  giro: string;
  descripcion: string | null;
  direccion: string | null;
  telefono: string | null;
  correo: string | null;
  horario: string | null;
  logo_uri: string | null;
  a_domicilio: boolean;
  zona_entrega: string | null;
  abierto: boolean;
  dueno_id: string | null;
  lat: number | string | null;
  lng: number | string | null;
  maps_url: string | null;
  del_directorio: boolean;
  apartado_minutos: number;
  acepta_pedidos: boolean;
  acepta_transferencia: boolean;
  /** Cobra también con tarjeta por un link de pago (puede faltar si la base de datos es de una versión anterior). */
  acepta_tarjeta?: boolean | null;
  /** Horario automático (pueden faltar en copias guardadas de versiones anteriores). */
  horario_auto?: boolean | null;
  horario_semana?: unknown;
  /** La racha «Negocio al día» (pueden faltar si la base de datos es de una versión anterior). */
  racha_dias?: number | null;
  racha_mejor?: number | null;
  racha_ultimo?: string | null;
  racha_descanso?: string | null;
  creado: string;
}

export interface FilaProducto {
  id: string;
  negocio_id: string;
  nombre: string;
  precio: number | string | null;
  unidad: string;
  disponible: boolean;
  categoria: string;
  por_encargo: boolean;
  cantidad: number | string | null;
  apartado: number | string | null;
  actualizado: string;
  /** Lo que lee el asistente de cocina (pueden faltar en copias guardadas de versiones anteriores). */
  tipo?: string | null;
  etiquetas?: string[] | null;
  ingrediente?: string | null;
  /** Detalle que ve el cliente (pueden faltar en copias guardadas de versiones anteriores). */
  descripcion?: string | null;
  caracteristicas?: string[] | null;
  /** La foto solo viaja cuando se pide (ver `COLUMNAS_PRODUCTO`); `foto_huella` dice si hay y cuándo cambió. */
  foto_uri?: string | null;
  foto_huella?: string | null;
  medios?: boolean | null;
  /** Borrador (llega con la actualización «productos en borrador»; sin ella la columna no existe). */
  borrador?: boolean | null;
}

/**
 * Las columnas de un producto SIN la foto (que pesa unos 22 KB por producto). La lista de productos se lee con estas
 * columnas y cada foto se baja aparte, solo cuando se va a ver (src/lib/fotos.ts).
 */
export const COLUMNAS_PRODUCTO =
  'id,negocio_id,nombre,precio,unidad,disponible,categoria,por_encargo,cantidad,apartado,actualizado,tipo,etiquetas,ingrediente,descripcion,caracteristicas,medios,foto_huella,borrador';

let selectProductos: string = COLUMNAS_PRODUCTO;
/** Qué columnas pedir: las de arriba o, si esta base de datos todavía no tiene `foto_huella`, todas. */
export const columnasProducto = () => selectProductos;
export function usarTodasLasColumnasProducto() {
  selectProductos = '*';
}
/** ¿El error dice que falta una columna (la base de datos todavía no tiene la actualización de la versión 2)? */
export function esColumnaFaltante(e: unknown): boolean {
  const x = e as { code?: string; message?: string } | null;
  return !!x && (x.code === '42703' || /foto_huella/.test(String(x.message ?? '')));
}

/** Una huella corta y barata de una foto (para las fotos que llegan sin la huella de la base de datos). */
export function huellaLocal(uri: string): string {
  let h = 2166136261;
  const paso = Math.max(1, Math.floor(uri.length / 400));
  for (let i = 0; i < uri.length; i += paso) h = Math.imul(h ^ uri.charCodeAt(i), 16777619) >>> 0;
  return `l${uri.length.toString(36)}${h.toString(36)}`;
}

export interface FilaAviso {
  id: string;
  negocio_id: string;
  tipo: string;
  texto: string;
  producto_id: string | null;
  festividad: string | null;
  creado: string;
  hasta: string | null;
}

export interface FilaResena {
  id: string;
  negocio_id: string;
  autor_id: string;
  autor_nombre: string;
  estrellas: number;
  etiquetas: string[] | null;
  comentario: string | null;
  creado: string;
}

export interface FilaFavorito {
  id: string;
  usuario_id: string;
  negocio_id: string;
}

export interface FilaConversacion {
  id: string;
  negocio_id: string;
  cliente_id: string;
  cliente_nombre: string;
  creado: string;
  ultimo_texto: string | null;
  ultimo_autor: string | null;
  ultimo_en: string | null;
  leido_cliente: string;
  leido_negocio: string;
}

export interface FilaMensaje {
  id: string;
  conversacion_id: string;
  autor_id: string;
  texto: string;
  creado: string;
  tipo?: string | null;
  pedido_id?: string | null;
}

export interface FilaPedido {
  id: string;
  codigo: string;
  negocio_id: string;
  cliente_id: string;
  cliente_nombre: string;
  cliente_telefono: string | null;
  estado: string;
  motivo: string | null;
  entrega: string;
  direccion: string | null;
  pago: string;
  pago_estado: string;
  referencia_pago: string | null;
  nota: string | null;
  items: number;
  subtotal: number | string;
  descuento_pct: number;
  descuento: number | string;
  total: number | string;
  beneficio: string | null;
  vence_en: string | null;
  /** Estas columnas llegan con la actualización «pedido por producto»; una base sin ella no las trae. */
  si_falta?: string | null;
  revision?: string | null;
  revisiones?: number | null;
  total_antes?: number | string | null;
  cambios?: unknown;
  creado: string;
  actualizado: string;
}

export interface FilaDetalle {
  id: string;
  pedido_id: string;
  producto_id: string | null;
  nombre: string;
  unidad: string;
  precio: number | string;
  cantidad: number | string;
  importe: number | string;
  propuesta?: string | null;
  propuesta_cantidad?: number | string | null;
  propuesta_producto_id?: string | null;
  propuesta_nombre?: string | null;
  propuesta_unidad?: string | null;
  propuesta_precio?: number | string | null;
}

export interface FilaFrecuente {
  id: string;
  negocio_id: string;
  cliente_id: string;
  cliente_nombre: string;
  descuento_pct: number;
  beneficio: string | null;
}

export interface Favorito {
  id: string;
  usuarioId: string;
  negocioId: string;
}

/* ───────── de la base a la app ───────── */

const ms = (t: string | null | undefined) => {
  if (!t) return 0;
  const v = Date.parse(t);
  return Number.isFinite(v) ? v : 0;
};
const num = (v: number | string | null | undefined): number | undefined => {
  if (v === null || v === undefined || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : undefined;
};
const txt = (v: string | null | undefined): string | undefined => (v === null || v === undefined || v === '' ? undefined : v);

export const negocioDeFila = (f: FilaNegocio): Negocio => ({
  id: f.id,
  nombre: f.nombre,
  giro: f.giro,
  descripcion: txt(f.descripcion),
  direccion: txt(f.direccion),
  telefono: txt(f.telefono),
  correo: txt(f.correo),
  horario: txt(f.horario),
  logoUri: txt(f.logo_uri),
  aDomicilio: !!f.a_domicilio,
  zonaEntrega: txt(f.zona_entrega),
  abierto: !!f.abierto,
  duenoId: f.dueno_id ?? undefined,
  lat: num(f.lat),
  lng: num(f.lng),
  mapsUrl: txt(f.maps_url),
  delDirectorio: !!f.del_directorio,
  apartadoMin: f.apartado_minutos ?? 60,
  aceptaPedidos: f.acepta_pedidos ?? true,
  aceptaTransferencia: !!f.acepta_transferencia,
  aceptaTarjeta: !!f.acepta_tarjeta,
  horarioAuto: !!f.horario_auto,
  horarioSemana: leerSemana(f.horario_semana),
  // Sin esas columnas (base de datos de una versión anterior) no hay racha, y la app no muestra la tarjeta ni el sello.
  racha: 'racha_dias' in f ? estadoDeFila(f) : undefined,
  creado: ms(f.creado),
});

const ETIQUETAS_VALIDAS: ReadonlySet<string> = new Set([
  'dulce', 'salado', 'picante', 'acido', 'amargo', 'desayuno', 'comida', 'cena', 'botana', 'postre', 'bebida',
  'carne', 'proteina', 'sinCarne', 'caliente',
]);
const TIPOS_AVISO_VALIDOS: ReadonlySet<string> = new Set(['agotado', 'hay', 'promo', 'regalo', 'cerrado', 'general']);

export const productoDeFila = (f: FilaProducto): Producto => {
  const etiquetas = (f.etiquetas ?? []).filter((e) => ETIQUETAS_VALIDAS.has(e)) as Etiqueta[];
  return {
    id: f.id,
    negocioId: f.negocio_id,
    nombre: f.nombre,
    precio: num(f.precio),
    unidad: f.unidad,
    disponible: !!f.disponible,
    categoria: f.categoria as CategoriaProducto,
    // Vacío = el comerciante no lo corrigió: el asistente lo deduce del nombre.
    tipo: f.tipo === 'ingrediente' || f.tipo === 'preparado' ? (f.tipo as TipoProducto) : undefined,
    etiquetas: etiquetas.length > 0 ? etiquetas : undefined,
    ingrediente: txt(f.ingrediente),
    porEncargo: !!f.por_encargo,
    descripcion: txt(f.descripcion),
    caracteristicas: f.caracteristicas && f.caracteristicas.length > 0 ? f.caracteristicas.filter((c) => typeof c === 'string' && c.trim()).slice(0, 6) : undefined,
    // La foto no viaja con la lista: solo se sabe si hay y cuándo cambió (la foto se baja aparte)
    tieneFoto: !!(f.foto_huella || f.foto_uri),
    fotoHuella: txt(f.foto_huella) ?? (f.foto_uri ? huellaLocal(f.foto_uri) : undefined),
    medios: f.medios == null ? undefined : !!f.medios,
    borrador: f.borrador ? true : undefined,
    cantidad: num(f.cantidad),
    apartado: num(f.apartado) ?? 0,
    actualizado: ms(f.actualizado),
  };
};

export const avisoDeFila = (f: FilaAviso): Aviso => ({
  id: f.id,
  negocioId: f.negocio_id,
  tipo: (TIPOS_AVISO_VALIDOS.has(f.tipo) ? f.tipo : 'general') as TipoAviso,
  texto: f.texto,
  productoId: f.producto_id ?? undefined,
  festividad: txt(f.festividad),
  fecha: ms(f.creado),
  hasta: f.hasta ? ms(f.hasta) : undefined,
});

export const resenaDeFila = (f: FilaResena): Resena => ({
  id: f.id,
  negocioId: f.negocio_id,
  autorId: f.autor_id,
  autor: f.autor_nombre,
  estrellas: f.estrellas,
  etiquetas: f.etiquetas ?? [],
  comentario: f.comentario ?? '',
  fecha: ms(f.creado),
});

export const favoritoDeFila = (f: FilaFavorito): Favorito => ({ id: f.id, usuarioId: f.usuario_id, negocioId: f.negocio_id });

export const conversacionDeFila = (f: FilaConversacion): Conversacion => ({
  id: f.id,
  negocioId: f.negocio_id,
  clienteId: f.cliente_id,
  clienteNombre: f.cliente_nombre,
  creado: ms(f.creado),
  ultimoTexto: txt(f.ultimo_texto),
  ultimoAutor: f.ultimo_autor ?? undefined,
  ultimoEn: f.ultimo_en ? ms(f.ultimo_en) : undefined,
  leidoCliente: ms(f.leido_cliente),
  leidoNegocio: ms(f.leido_negocio),
});

export const mensajeDeFila = (f: FilaMensaje): Mensaje => ({
  id: f.id,
  conversacionId: f.conversacion_id,
  autorId: f.autor_id,
  texto: f.texto,
  creado: ms(f.creado),
  tipo: (f.tipo === 'pedido' || f.tipo === 'aviso' ? f.tipo : 'texto') as TipoMensaje,
  pedidoId: f.pedido_id ?? undefined,
});

export const pedidoDeFila = (f: FilaPedido): Pedido => ({
  id: f.id,
  codigo: f.codigo,
  negocioId: f.negocio_id,
  clienteId: f.cliente_id,
  clienteNombre: f.cliente_nombre,
  clienteTelefono: f.cliente_telefono ?? '',
  estado: f.estado as EstadoPedido,
  motivo: txt(f.motivo),
  entrega: f.entrega as EntregaPedido,
  direccion: txt(f.direccion),
  pago: f.pago as PagoPedido,
  pagoEstado: f.pago_estado as EstadoPago,
  referenciaPago: txt(f.referencia_pago),
  nota: txt(f.nota),
  items: f.items,
  subtotal: num(f.subtotal) ?? 0,
  descuentoPct: f.descuento_pct ?? 0,
  descuento: num(f.descuento) ?? 0,
  total: num(f.total) ?? 0,
  beneficio: txt(f.beneficio),
  venceEn: f.vence_en ? ms(f.vence_en) : undefined,
  siFalta: siFaltaDe(f.si_falta),
  revision: f.revision === 'espera_cliente' ? 'espera_cliente' : 'ninguna',
  revisiones: f.revisiones ?? 0,
  totalAntes: num(f.total_antes),
  cambios: cambiosDe(f.cambios),
  creado: ms(f.creado),
  actualizado: ms(f.actualizado),
});

const TIPOS_PROPUESTA: TipoPropuesta[] = ['sin_existencia', 'parcial', 'cambio'];

/** Lo que dice la base de datos sobre qué hacer si falta algo; lo que no se entiende vale «avísame». */
export const siFaltaDe = (v: unknown): SiFalta => (v === 'parecido' || v === 'quitar' || v === 'cancelar' ? v : 'avisame');

/** Historial de cambios de un pedido, tal como lo guarda la base de datos (`pedidos.cambios`). */
export function cambiosDe(v: unknown): CambioPedido[] {
  if (!Array.isArray(v)) return [];
  const out: CambioPedido[] = [];
  for (const x of v) {
    if (!x || typeof x !== 'object') continue;
    const o = x as Record<string, unknown>;
    if (!TIPOS_PROPUESTA.includes(o.tipo as TipoPropuesta) || typeof o.nombre !== 'string') continue;
    out.push({
      tipo: o.tipo as TipoPropuesta,
      nombre: o.nombre,
      unidad: typeof o.unidad === 'string' ? o.unidad : '',
      antes: num(o.antes as number | string | null) ?? 0,
      despues: num(o.despues as number | string | null),
      porNombre: txt(typeof o.por_nombre === 'string' ? o.por_nombre : null),
      porUnidad: txt(typeof o.por_unidad === 'string' ? o.por_unidad : null),
      porCantidad: num(o.por_cantidad as number | string | null),
      porPrecio: num(o.por_precio as number | string | null),
    });
  }
  return out;
}

export const lineaDeFila = (f: FilaDetalle): LineaPedido => ({
  id: f.id,
  pedidoId: f.pedido_id,
  productoId: f.producto_id ?? undefined,
  nombre: f.nombre,
  unidad: f.unidad,
  precio: num(f.precio) ?? 0,
  cantidad: num(f.cantidad) ?? 0,
  importe: num(f.importe) ?? 0,
  propuesta: propuestaDeFila(f),
});

/** La propuesta del negocio para una línea, si hay (y si está completa). */
function propuestaDeFila(f: FilaDetalle): PropuestaLinea | undefined {
  if (f.propuesta === 'sin_existencia') return { tipo: 'sin_existencia' };
  if (f.propuesta === 'parcial') {
    const cantidad = num(f.propuesta_cantidad);
    return cantidad == null ? undefined : { tipo: 'parcial', cantidad };
  }
  if (f.propuesta === 'cambio') {
    const cantidad = num(f.propuesta_cantidad);
    const precio = num(f.propuesta_precio);
    if (cantidad == null || precio == null || !f.propuesta_nombre) return undefined;
    return {
      tipo: 'cambio',
      cantidad,
      productoId: f.propuesta_producto_id ?? undefined,
      nombre: f.propuesta_nombre,
      unidad: f.propuesta_unidad ?? '',
      precio,
    };
  }
  return undefined;
}

export const frecuenteDeFila = (f: FilaFrecuente): ClienteFrecuente => ({
  id: f.id,
  negocioId: f.negocio_id,
  clienteId: f.cliente_id,
  clienteNombre: f.cliente_nombre,
  descuentoPct: f.descuento_pct ?? 0,
  beneficio: txt(f.beneficio),
});

/* ───────── de la app a la base ───────── */

/** Texto vacío = borrar el dato (NULL). */
const nulo = (v: string | undefined | null) => {
  const t = (v ?? '').trim();
  return t ? t : null;
};

/** Solo incluye lo que viene en el cambio; los campos que llegan vacíos se borran. */
export function filaDeCambioNegocio(p: Partial<Negocio>): Record<string, unknown> {
  const f: Record<string, unknown> = {};
  if ('nombre' in p) f.nombre = (p.nombre ?? '').trim();
  if ('giro' in p) f.giro = (p.giro ?? '').trim();
  if ('descripcion' in p) f.descripcion = nulo(p.descripcion);
  if ('direccion' in p) f.direccion = nulo(p.direccion);
  if ('telefono' in p) f.telefono = nulo(p.telefono);
  if ('correo' in p) f.correo = nulo(p.correo);
  if ('horario' in p) f.horario = nulo(p.horario);
  if ('logoUri' in p) f.logo_uri = p.logoUri || null;
  if ('aDomicilio' in p) f.a_domicilio = !!p.aDomicilio;
  if ('zonaEntrega' in p) f.zona_entrega = nulo(p.zonaEntrega);
  if ('abierto' in p) f.abierto = !!p.abierto;
  if ('lat' in p || 'lng' in p) {
    const ok = typeof p.lat === 'number' && typeof p.lng === 'number';
    f.lat = ok ? p.lat : null;
    f.lng = ok ? p.lng : null;
  }
  if ('mapsUrl' in p) f.maps_url = nulo(p.mapsUrl);
  if ('apartadoMin' in p && typeof p.apartadoMin === 'number') f.apartado_minutos = Math.round(p.apartadoMin);
  if ('aceptaPedidos' in p) f.acepta_pedidos = !!p.aceptaPedidos;
  if ('aceptaTransferencia' in p) f.acepta_transferencia = !!p.aceptaTransferencia;
  return f;
}

/* ───────── errores ───────── */

export const SIN_CONEXION = 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.';

interface ErrorLike {
  message?: string;
  code?: string;
  status?: number;
  name?: string;
  error_code?: string;
}

/** ¿El problema es de red (sin internet o servidor inalcanzable) y no de los datos? */
export function esErrorDeRed(e: unknown): boolean {
  const x = (e ?? {}) as ErrorLike;
  const m = `${x.message ?? ''} ${x.name ?? ''}`.toLowerCase();
  return (
    x.name === 'AuthRetryableFetchError' ||
    x.status === 0 ||
    /failed to fetch|network request failed|network error|networkerror|load failed|fetch failed|timeout|timed out|aborted/.test(m)
  );
}

/**
 * ¿El error es que la base de datos todavía no tiene una función o una columna que la app nueva espera? Pasa cuando se instala la
 * app antes de aplicar la última actualización de la base de datos (una versión anterior del servidor). Así la app puede decir
 * «todavía no está disponible» en lugar de «algo salió mal».
 */
export function faltaEnLaBase(e: unknown): boolean {
  const x = (e ?? {}) as ErrorLike;
  const c = x.code ?? '';
  return c === 'PGRST202' || c === 'PGRST204' || c === '42883' || c === '42703' || /could not find the|schema cache/i.test(x.message ?? '');
}

/** Mensaje en español para cualquier error de Supabase (cuentas o tablas). */
export function textoError(e: unknown): string {
  const x = (e ?? {}) as ErrorLike;
  if (esErrorDeRed(e)) return SIN_CONEXION;
  const codigo = x.error_code ?? x.code ?? '';
  const m = (x.message ?? '').toLowerCase();
  switch (codigo) {
    case 'invalid_credentials':
      return 'Correo o contraseña incorrectos.';
    case 'email_not_confirmed':
      return 'Falta confirmar tu correo. Abre el mensaje que te enviamos y vuelve a intentarlo.';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
    case 'over_sms_send_rate_limit':
      return 'Se hicieron demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
    case 'weak_password':
      return 'Esa contraseña es muy fácil de adivinar. Usa otra más larga.';
    case 'email_address_invalid':
    case 'validation_failed':
      return 'Ese correo no parece válido. Revísalo.';
    case 'signup_disabled':
      return 'En este momento no se pueden crear cuentas nuevas.';
    case 'user_already_exists':
    case 'email_exists':
      return 'Ese correo ya tiene una cuenta.';
    case 'same_password':
      return 'La contraseña nueva debe ser distinta a la actual.';
    case '23505':
      return 'Eso ya existe.';
    case '23514':
      return 'Algún dato no tiene el formato correcto. Revísalo e inténtalo de nuevo.';
    case '42501':
      return 'No tienes permiso para hacer eso.';
    case 'PGRST301':
    case 'PGRST303':
      return 'Tu sesión venció. Inicia sesión otra vez.';
    default:
  }
  if (/jwt|token is expired|session/.test(m) && /expired|invalid|missing/.test(m)) return 'Tu sesión venció. Inicia sesión otra vez.';
  if (/rate limit/.test(m)) return 'Se hicieron demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
  // Los avisos que escribe nuestra propia base de datos (disparadores y funciones) ya vienen en español.
  if (codigo === 'P0001' && x.message) return x.message;
  return 'Algo salió mal. Inténtalo de nuevo en un momento.';
}
