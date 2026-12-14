import { RANGOS, rangoDe } from './juegoBoti';

/**
 * «Regalitos de Boti»: cada rango que se gana en «Boti al vuelo» abre cosas nuevas para Boti y para el juego.
 * Son tres clases de regalo, y de cada una se usa una a la vez:
 *   · Para Boti ........ un accesorio que trae puesto en toda la app (moñito, lentes, corona de flores, corona dorada).
 *   · Cielos del juego .. los colores del fondo mientras se juega (de día a noche).
 *   · Sonidos del juego . el instrumento de las notas que suenan al atrapar cosas (cajita de música, campanitas, arpa, burbujas).
 *
 * Aquí está solo la lógica y los datos, sin pantallas ni sonido: se puede probar con Node (`pruebas/regalitos.test.mjs`).
 * Lo que se abre sale siempre del récord (que ya se guarda en el teléfono); lo único que se guarda aparte es qué regalo está puesto.
 * Un regalo que todavía no se ha abierto nunca se puede poner, aunque alguien edite lo guardado.
 *
 * Autor: José David Pérez Miguel
 */

export type TipoRegalo = 'sombrero' | 'cielo' | 'sonido';

export interface Regalo {
  id: string;
  tipo: TipoRegalo;
  nombre: string;
  /** Una frase corta y cariñosa. */
  texto: string;
  /** Con qué rango se abre (la posición en `RANGOS`: 0 es el de inicio y viene abierto). */
  rango: number;
}

export const TIPOS: readonly { tipo: TipoRegalo; titulo: string; ayuda: string }[] = [
  { tipo: 'sombrero', titulo: 'Para Boti', ayuda: 'Lo que trae puesto en toda la app.' },
  { tipo: 'cielo', titulo: 'Cielos del juego', ayuda: 'El fondo de «Boti al vuelo».' },
  { tipo: 'sonido', titulo: 'Sonidos del juego', ayuda: 'Las notas que suenan al atrapar.' },
];

export const REGALOS: readonly Regalo[] = [
  // lo que viene de inicio
  { id: 'ninguno', tipo: 'sombrero', nombre: 'Boti tal cual', texto: 'Su bolsita de siempre, sin nada extra.', rango: 0 },
  { id: 'dia', tipo: 'cielo', nombre: 'Cielo de día', texto: 'Empieza claro y se va haciendo de noche.', rango: 0 },
  { id: 'boti', tipo: 'sonido', nombre: 'Notas de Boti', texto: 'Las notas de siempre, suavecitas.', rango: 0 },
  // Mandadero
  { id: 'monio', tipo: 'sombrero', nombre: 'Moñito rosa', texto: 'Un moño de lunares para las asas.', rango: 1 },
  { id: 'menta', tipo: 'cielo', nombre: 'Cielo de menta', texto: 'Verdecito fresco, como hierbabuena.', rango: 1 },
  { id: 'cajita', tipo: 'sonido', nombre: 'Cajita de música', texto: 'Notitas chiquitas y brillantes.', rango: 1 },
  // Marchante
  { id: 'lentes', tipo: 'sombrero', nombre: 'Lentes de sol', texto: 'Para ir de compras con mucho estilo.', rango: 2 },
  { id: 'algodon', tipo: 'cielo', nombre: 'Algodón de azúcar', texto: 'Rosa y lila, dulce como el algodón.', rango: 2 },
  { id: 'campanas', tipo: 'sonido', nombre: 'Campanitas', texto: 'Suenan largo y bonito.', rango: 2 },
  // Casero de oro
  { id: 'flores', tipo: 'sombrero', nombre: 'Corona de flores', texto: 'Flores del mercado para Boti.', rango: 3 },
  { id: 'atardecer', tipo: 'cielo', nombre: 'Atardecer de oro', texto: 'Naranja, durazno y rosa al caer el sol.', rango: 3 },
  { id: 'arpa', tipo: 'sonido', nombre: 'Arpa', texto: 'Cuerditas cálidas y tranquilas.', rango: 3 },
  // Rey del mercado
  { id: 'corona', tipo: 'sombrero', nombre: 'Corona dorada', texto: 'Para el rey (o la reina) del mercado.', rango: 4 },
  { id: 'aurora', tipo: 'cielo', nombre: 'Aurora', texto: 'Verdes y violetas que brillan de noche.', rango: 4 },
  { id: 'burbujas', tipo: 'sonido', nombre: 'Burbujas', texto: 'Cada nota hace «blup» y sube.', rango: 4 },
];

export type Paleta = readonly [string, string];

/**
 * Los colores del cielo en cinco momentos (de arriba hacia abajo): día, mañana, tarde, anochecer y noche. El juego va pasando
 * de uno a otro conforme se atrapan cosas. Los de cada cielo son pasteles que combinan con el verde y el ámbar de Mercaboot.
 */
export const CIELOS: Record<string, readonly Paleta[]> = {
  dia: [
    ['#D5F4E4', '#FFF7DE'],
    ['#FFE2D1', '#FFF4DE'],
    ['#FFC6DC', '#FFE9C4'],
    ['#CDB6F7', '#FFD8E8'],
    ['#2A2C70', '#7C6DF7'],
  ],
  menta: [
    ['#CFF5EC', '#F2FFF8'],
    ['#BDEBDD', '#EAF8E0'],
    ['#A8E0D2', '#FFF1D2'],
    ['#7FC9C3', '#D9E8FF'],
    ['#123F4A', '#3E8E9B'],
  ],
  algodon: [
    ['#FFD9EC', '#EFE3FF'],
    ['#FFC6E3', '#E4DBFF'],
    ['#F5B5DC', '#D5D0FF'],
    ['#C9A6F0', '#FFD1EA'],
    ['#3A1F63', '#B05FC9'],
  ],
  atardecer: [
    ['#FFE7B8', '#FFF3DC'],
    ['#FFD08A', '#FFE1C7'],
    ['#FFA977', '#FFC4D1'],
    ['#E9709C', '#FFB98A'],
    ['#3B1A4D', '#C4476F'],
  ],
  aurora: [
    ['#D8F7EE', '#E6E0FF'],
    ['#B9F0DD', '#DCD0FF'],
    ['#8FE3C8', '#C6B8FF'],
    ['#5FC7B0', '#B9A0F2'],
    ['#0F2C3F', '#4B3E9A'],
  ],
};

/** Los colores de un cielo (si el nombre no existe, el de día: nunca falla). */
export const paletasDe = (cielo: string | null | undefined): readonly Paleta[] =>
  cielo && Object.prototype.hasOwnProperty.call(CIELOS, cielo) ? CIELOS[cielo] : CIELOS.dia;

/** El paquete de notas de un sonido (`null` con las notas de siempre). */
export const paqueteDe = (sonido: string | null | undefined): string | null => (sonido && sonido !== 'boti' ? sonido : null);

export const regaloPorId = (tipo: TipoRegalo, id: string | null | undefined): Regalo | undefined => REGALOS.find((r) => r.tipo === tipo && r.id === id);
export const regalosDe = (tipo: TipoRegalo): Regalo[] => REGALOS.filter((r) => r.tipo === tipo);

/* ───────── qué está abierto ───────── */

/** La posición del rango que le toca a un récord (0 es Bolsita nueva). */
export function posicionDeRango(record: number): number {
  return Math.max(0, RANGOS.findIndex((r) => r.nombre === rangoDe(record).nombre));
}

export const estaAbierto = (regalo: Regalo, record: number): boolean => regalo.rango <= posicionDeRango(record);

/** Todo lo que un récord ya abrió. */
export const abiertosCon = (record: number): Regalo[] => REGALOS.filter((r) => estaAbierto(r, record));

/** Lo que se abre al subir de un récord a otro (vacío si no cambió de rango). */
export function regalosNuevos(antes: number, despues: number): Regalo[] {
  const a = posicionDeRango(antes);
  const d = posicionDeRango(despues);
  return d > a ? REGALOS.filter((r) => r.rango > a && r.rango <= d) : [];
}

/** Cuántos puntos de récord faltan para abrir un regalo (0 si ya está abierto). */
export function faltanPuntos(regalo: Regalo, record: number): number {
  if (estaAbierto(regalo, record)) return 0;
  return Math.max(0, RANGOS[regalo.rango].desde - Math.max(0, Math.floor(record) || 0));
}

/** Cuántos regalos hay abiertos y cuántos son en total. */
export const resumenDeRegalos = (record: number): { abiertos: number; total: number } => ({ abiertos: abiertosCon(record).length, total: REGALOS.length });

/* ───────── lo que está puesto ───────── */

export interface Puesto {
  sombrero: string;
  cielo: string;
  sonido: string;
}

export const PUESTO_INICIAL: Puesto = { sombrero: 'ninguno', cielo: 'dia', sonido: 'boti' };

/** Lee lo guardado. Lo que no exista, o que todavía no se haya abierto, se cambia por lo de inicio (nunca falla). */
export function leerPuesto(texto: string | null | undefined, record: number): Puesto {
  if (!texto) return PUESTO_INICIAL;
  let v: Partial<Record<keyof Puesto, unknown>>;
  try {
    const crudo: unknown = JSON.parse(texto);
    if (!crudo || typeof crudo !== 'object') return PUESTO_INICIAL;
    v = crudo as Partial<Record<keyof Puesto, unknown>>;
  } catch {
    return PUESTO_INICIAL;
  }
  const bueno = (tipo: TipoRegalo): string => {
    const r = typeof v[tipo] === 'string' ? regaloPorId(tipo, v[tipo] as string) : undefined;
    return r && estaAbierto(r, record) ? r.id : PUESTO_INICIAL[tipo];
  };
  return { sombrero: bueno('sombrero'), cielo: bueno('cielo'), sonido: bueno('sonido') };
}

/** Pone un regalo (devuelve lo mismo si todavía no se ha abierto). */
export function ponerRegalo(puesto: Puesto, regalo: Regalo, record: number): Puesto {
  if (!estaAbierto(regalo, record)) return puesto;
  if (puesto[regalo.tipo] === regalo.id) return puesto;
  return { ...puesto, [regalo.tipo]: regalo.id };
}

/** Lo que se puede poner en este momento: lo puesto que ya no sea válido (por ejemplo, si bajó el récord) vuelve a lo de inicio. */
export const puestoValido = (puesto: Puesto, record: number): Puesto => leerPuesto(JSON.stringify(puesto), record);

/** Dónde se guarda en el teléfono lo que está puesto. */
export const CLAVE_REGALITOS = 'mercaboot:regalitos:v1';
