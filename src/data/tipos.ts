/** Tipos de datos de Mercaboot (versión final: cuentas, negocios, productos, ubicación, chat, pedidos, reseñas y avisos). */

import type { EstadoRacha } from '../lib/rachaNegocio';

/** Un punto del mapa. */
export interface Coord {
  lat: number;
  lng: number;
}

export type Rol = 'cliente' | 'comerciante';

/** Sabor con el que el asistente entiende un producto (dulce, salado…). */
export type Sabor = 'dulce' | 'salado' | 'picante' | 'acido' | 'amargo';

/** Momento del día o tipo de platillo para el que sirve algo. */
export type Momento = 'desayuno' | 'comida' | 'cena' | 'botana' | 'postre' | 'bebida';

/**
 * Todo lo que el asistente puede leer de un producto: sabor, momento, qué lleva y cómo se sirve.
 * 'carne' = lleva carne, pollo o pescado · 'sinCarne' = no lleva · 'proteina' = buena fuente (carne, huevo, queso, frijol…)
 */
export type Etiqueta = Sabor | Momento | 'carne' | 'proteina' | 'sinCarne' | 'caliente';

/** 'ingrediente' = para cocinar en casa · 'preparado' = platillo, postre o bebida que ya se come o se bebe. */
export type TipoProducto = 'ingrediente' | 'preparado';

export type CategoriaProducto =
  | 'carne'
  | 'ave'
  | 'pescado'
  | 'lacteo'
  | 'masa'
  | 'pan'
  | 'verdura'
  | 'fruta'
  | 'despensa'
  | 'dulce'
  | 'bebida'
  | 'preparado'
  | 'otro';

export interface Cuenta {
  id: string;
  nombre: string;
  correo: string;
  telefono: string;
  /**
   * Modo en el que está usando la app ahora. Una misma cuenta sirve para comprar y para vender:
   * todos pueden usar el modo cliente, y el modo comerciante existe cuando la cuenta tiene un negocio.
   */
  rol: Rol;
  /** Foto de perfil (data URI). */
  fotoUri?: string;
  /** Negocio que administra la cuenta (si ya abrió uno). */
  negocioId?: string;
}

/** Un tramo del día en el que el negocio atiende: ["08:00", "14:00"]. Si el final es «antes» que el inicio, pasa de medianoche. */
export type RangoHorario = [string, string];

/** Siete días, de domingo (lugar 0) a sábado (lugar 6). Cada día: sus tramos (hasta 2) o `null` si cierra. */
export type HorarioSemana = (RangoHorario[] | null)[];

export interface Negocio {
  id: string;
  nombre: string;
  giro: string;
  descripcion?: string;
  /** Calle o referencia en texto. */
  direccion?: string;
  telefono?: string;
  correo?: string;
  horario?: string;
  /** Logo (data URI). */
  logoUri?: string;
  aDomicilio: boolean;
  zonaEntrega?: string;
  abierto: boolean;
  /** Dónde está el negocio en el mapa (lo guarda el comerciante). */
  lat?: number;
  lng?: number;
  /** Enlace de Google Maps, para negocios cuyo punto exacto no se pudo leer. */
  mapsUrl?: string;
  /** Es una tienda que ya estaba en la lista de la comunidad (se reclama con código y, al soltarla, vuelve a la lista). */
  delDirectorio?: boolean;
  /** Cuenta del comerciante. Si no existe, el negocio está en el directorio pero nadie lo ha reclamado. */
  duenoId?: string;
  /** Horario de la semana (domingo a sábado). Si falta, el negocio solo tiene el texto de `horario`. */
  horarioSemana?: HorarioSemana;
  /** Si está encendido, la base de datos abre y cierra el negocio sola según `horarioSemana` (hora de Oaxaca). */
  horarioAuto?: boolean;
  /** Cuántos minutos guarda el negocio un pedido apartado antes de soltarlo (15 a 1440). */
  apartadoMin: number;
  /** ¿Recibe pedidos por la app? (si no, solo mensajes). */
  aceptaPedidos: boolean;
  /** ¿Acepta pago por transferencia? (los datos para pagar son privados y solo llegan con un pedido aceptado). */
  aceptaTransferencia: boolean;
  /**
   * ¿También cobra con tarjeta mediante su propio «link de pago»? Lo prende la base de datos sola cuando el negocio guarda su link
   * (el link en sí es privado y solo llega al cliente de un pedido aceptado). Puede faltar en copias de versiones anteriores.
   */
  aceptaTarjeta?: boolean;
  /** La racha «Negocio al día»: la cuenta la base de datos y los clientes ven el sello (ver lib/rachaNegocio.ts). Puede faltar en copias de versiones anteriores. */
  racha?: EstadoRacha;
  creado: number;
}

export interface Producto {
  id: string;
  negocioId: string;
  nombre: string;
  precio?: number;
  unidad: string;
  disponible: boolean;
  categoria: CategoriaProducto;
  /** Para cocinar o ya preparado. Si falta, la app lo deduce del nombre y del giro del negocio. */
  tipo?: TipoProducto;
  /** Características generales que lee el asistente. Si faltan, la app las deduce del nombre. */
  etiquetas?: Etiqueta[];
  /** Ingrediente que reconoció el asistente a partir del nombre. */
  ingrediente?: string;
  /** Se prepara cuando alguien lo pide (pasteles, platillos…). */
  porEncargo?: boolean;
  /** Descripción que ve el cliente en el detalle del producto (opcional). */
  descripcion?: string;
  /** Características importantes que ve el cliente, por ejemplo «Ideal para caldos» (máx. 6). */
  caracteristicas?: string[];
  /**
   * ¿Tiene foto? La foto en sí NO viaja con la lista de productos (pesa unos 22 KB cada una): se baja solo cuando se va
   * a ver, con `useFotoProducto` (src/lib/fotos.ts). `fotoHuella` cambia cuando cambia la foto.
   */
  tieneFoto?: boolean;
  fotoHuella?: string;
  /** Se puede pedir en medios: ½, 1½, 2½… Si falta, la app lo deduce de la unidad (kg y litros sí). */
  medios?: boolean;
  /**
   * Borrador: lo ve solo el dueño del negocio (la base de datos no se lo entrega a nadie más) hasta que lo publica.
   * Un producto publicado no vuelve a ser borrador. Si falta, está publicado.
   */
  borrador?: boolean;
  /** Existencias (opcional): si el comerciante no las lleva, vale `undefined` y no hay límite. */
  cantidad?: number;
  /** Cuánto está apartado ahora en pedidos activos (lo calcula la base de datos). */
  apartado: number;
  actualizado: number;
}

/* ───────── avisos y reseñas ───────── */

export type TipoAviso = 'agotado' | 'hay' | 'promo' | 'regalo' | 'cerrado' | 'general';

/** Lo que publica el comerciante: se acabó algo, ya hay, promoción, regalo, cerrado hoy… */
export interface Aviso {
  id: string;
  negocioId: string;
  tipo: TipoAviso;
  texto: string;
  productoId?: string;
  /** Festividad a la que se refiere (ver data/festividades.ts). */
  festividad?: string;
  fecha: number;
  /** Después de este momento (ms) el aviso deja de mostrarse. */
  hasta?: number;
}

/** Reseña con estrellas: una por persona y por negocio. */
export interface Resena {
  id: string;
  negocioId: string;
  autorId: string;
  autor: string;
  estrellas: number;
  etiquetas: string[];
  comentario: string;
  fecha: number;
}

/** Conversación entre un cliente y un negocio (una por pareja). */
export interface Conversacion {
  id: string;
  negocioId: string;
  clienteId: string;
  clienteNombre: string;
  creado: number;
  ultimoTexto?: string;
  /** Quién escribió el último mensaje (id de cuenta). */
  ultimoAutor?: string;
  ultimoEn?: number;
  /** Hasta qué momento leyó cada parte; lo que llegó después está «sin leer». */
  leidoCliente: number;
  leidoNegocio: number;
}

/**
 * 'texto' = mensaje normal; 'pedido' = tarjeta de un pedido nuevo; 'aviso' = aviso del sistema
 * (un pedido cambió de estado, o el negocio te nombró cliente frecuente).
 */
export type TipoMensaje = 'texto' | 'pedido' | 'aviso';

export interface Mensaje {
  id: string;
  conversacionId: string;
  autorId: string;
  texto: string;
  creado: number;
  tipo: TipoMensaje;
  /** Pedido al que se refiere la tarjeta o el aviso. */
  pedidoId?: string;
  /** Se está enviando (aún sin confirmar por el servidor). */
  pendiente?: boolean;
}

/* ───────── pedidos (carrito y apartado) ───────── */

export type EstadoPedido = 'pendiente' | 'aceptado' | 'listo' | 'completado' | 'cancelado' | 'vencido' | 'no_se_presento';
export type EntregaPedido = 'recoger' | 'domicilio';
export type PagoPedido = 'en_persona' | 'transferencia';
export type EstadoPago = 'por_pagar' | 'reportado' | 'confirmado';
/** Qué hacer si al negocio le falta algún producto del pedido (lo elige el cliente al apartar). */
export type SiFalta = 'avisame' | 'parecido' | 'quitar' | 'cancelar';
/** `espera_cliente` = el negocio cambió productos del pedido y falta que el cliente decida. */
export type RevisionPedido = 'ninguna' | 'espera_cliente';
export type TipoPropuesta = 'sin_existencia' | 'parcial' | 'cambio';

/** Lo que el negocio propone para una línea mientras el cliente decide. */
export interface PropuestaLinea {
  tipo: TipoPropuesta;
  /** `parcial`: cuánto sí hay. `cambio`: cuánto del producto nuevo. */
  cantidad?: number;
  /** Solo `cambio`: el producto con el que se cambia. */
  productoId?: string;
  nombre?: string;
  unidad?: string;
  precio?: number;
}

/** Un cambio que ya se hizo en un pedido (queda como historial para el cliente y el negocio). */
export interface CambioPedido {
  tipo: TipoPropuesta;
  nombre: string;
  unidad: string;
  /** Cuánto se había pedido. */
  antes: number;
  /** `parcial`: cuánto quedó. */
  despues?: number;
  /** `cambio`: por qué producto se cambió y cuánto. */
  porNombre?: string;
  porUnidad?: string;
  porCantidad?: number;
  porPrecio?: number;
}

/** Un pedido apartado por un cliente en un negocio. */
export interface Pedido {
  id: string;
  /** Código corto para decirlo en el mostrador, por ejemplo P-3F9A2. */
  codigo: string;
  negocioId: string;
  clienteId: string;
  clienteNombre: string;
  clienteTelefono: string;
  estado: EstadoPedido;
  /** Por qué se canceló o venció (texto listo para mostrar). */
  motivo?: string;
  entrega: EntregaPedido;
  direccion?: string;
  pago: PagoPedido;
  pagoEstado: EstadoPago;
  referenciaPago?: string;
  nota?: string;
  items: number;
  subtotal: number;
  descuentoPct: number;
  descuento: number;
  total: number;
  /** Beneficio de cliente frecuente que tenía al apartar (por ejemplo, un regalo). */
  beneficio?: string;
  /** Hasta cuándo se le guarda el pedido. Sin valor = ya no vence. */
  venceEn?: number;
  /** Lo que el cliente pidió que se haga si falta algo. */
  siFalta: SiFalta;
  revision: RevisionPedido;
  /** Cuántas veces el negocio ha mandado cambios (máximo 3). */
  revisiones: number;
  /** El total con el que se apartó, si luego cambió por faltantes. */
  totalAntes?: number;
  cambios: CambioPedido[];
  creado: number;
  actualizado: number;
}

/** Una línea de un pedido (con el precio y el nombre de cuando se apartó). */
export interface LineaPedido {
  id: string;
  pedidoId: string;
  productoId?: string;
  nombre: string;
  unidad: string;
  precio: number;
  cantidad: number;
  importe: number;
  /** Lo que el negocio propone para esta línea (solo mientras el cliente decide). */
  propuesta?: PropuestaLinea;
}

/** Cliente frecuente de un negocio, elegido por el comerciante. */
export interface ClienteFrecuente {
  id: string;
  negocioId: string;
  clienteId: string;
  clienteNombre: string;
  descuentoPct: number;
  beneficio?: string;
}

/** Un producto en el carrito del cliente (el carrito vive en el teléfono y es de un solo negocio). */
export interface LineaCarrito {
  productoId: string;
  cantidad: number;
}
