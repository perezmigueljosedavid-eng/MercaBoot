/**
 * La racha «Negocio al día»: cuántos días seguidos el comerciante mantiene al día lo que ven sus clientes.
 * Un día cuenta cuando el comerciante cambia un producto (precio, existencias, si hay o no hay), publica un aviso o toca
 * «Hoy todo sigue igual». Lo cuenta la base de datos sola (nadie la puede inflar desde la app); aquí está la misma cuenta
 * para leerla bien en el teléfono, con pruebas (`pruebas/racha-negocio.test.mjs`) que la comparan con la de la base de datos.
 *
 * Reglas:
 *  · Los días se cuentan en hora de México (UTC−6 todo el año).
 *  · Si hoy ya contó, no pasa nada. Si ayer contó, la racha sube uno. Si falló un día, la racha se rompe…
 *  · …salvo que sea su «día de descanso»: Boti perdona UN día, y solo uno cada 7 días (para domingos, enfermedades o la fiesta del pueblo).
 *  · Con 3 días seguidos el negocio gana el sello «Al día», que ven los clientes.
 *
 * Autor: José David Pérez Miguel
 */

/** Lo que guarda la base de datos en el negocio. Los días van como «AAAA-MM-DD». */
export interface EstadoRacha {
  racha: number;
  mejor: number;
  ultimo: string | null;
  descanso: string | null;
}

export const RACHA_VACIA: EstadoRacha = { racha: 0, mejor: 0, ultimo: null, descanso: null };

/** Cada cuántos días Boti puede perdonar un día. */
export const DIAS_ENTRE_DESCANSOS = 7;
/** Con cuántos días seguidos se gana el sello «Al día». */
export const DIAS_PARA_SELLO = 3;

const DIA = /^\d{4}-\d{2}-\d{2}$/;
const MS_DIA = 86_400_000;

/** Un día como número (días desde 1970), para restar fácil. `NaN` si no es un día válido. */
function numeroDeDia(d: string): number {
  if (!DIA.test(d)) return NaN;
  const [a, m, dd] = d.split('-').map(Number);
  const t = Date.UTC(a, m - 1, dd);
  const ok = new Date(t);
  return ok.getUTCFullYear() === a && ok.getUTCMonth() === m - 1 && ok.getUTCDate() === dd ? t / MS_DIA : NaN;
}

/** Cuántos días hay de `b` a `a` (positivo si `a` es después). */
export const restaDias = (a: string, b: string): number => numeroDeDia(a) - numeroDeDia(b);

export function sumaDias(d: string, n: number): string {
  const t = numeroDeDia(d);
  return Number.isNaN(t) ? d : new Date((t + n) * MS_DIA).toISOString().slice(0, 10);
}

/** La fecha de hoy en México («AAAA-MM-DD»). México ya no cambia de horario, así que siempre es UTC−6. */
export const diaDeHoy = (ahora: number = Date.now()): string => new Date(ahora - 6 * 3_600_000).toISOString().slice(0, 10);

/** La letra del día de la semana (D, L, M, M, J, V, S). */
export const letraDeDia = (d: string): string => 'DLMMJVS'[new Date(numeroDeDia(d) * MS_DIA).getUTCDay()] ?? '';
export const nombreDeDia = (d: string): string =>
  ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][new Date(numeroDeDia(d) * MS_DIA).getUTCDay()] ?? '';

/** ¿Puede Boti perdonar el día `perdido`? Solo si no hubo otro descanso en los 7 días anteriores. */
export const hayDescanso = (descanso: string | null, perdido: string): boolean => descanso === null || restaDias(perdido, descanso) >= DIAS_ENTRE_DESCANSOS;

/**
 * El estado después de que el comerciante mantiene su negocio al día en `hoy`. Es la misma cuenta que hace la base de datos
 * (función `_racha_siguiente`); si cambia una, cambia la otra.
 */
export function marcarDia(e: EstadoRacha, hoy: string): EstadoRacha {
  if (Number.isNaN(numeroDeDia(hoy))) return e;
  const mejor = (r: number) => Math.max(e.mejor, r);
  if (e.ultimo !== null && restaDias(hoy, e.ultimo) <= 0) return { ...e, mejor: mejor(e.racha) };
  if (e.ultimo === null) return { racha: 1, mejor: mejor(1), ultimo: hoy, descanso: e.descanso };
  const brecha = restaDias(hoy, e.ultimo);
  if (brecha === 1) return { racha: e.racha + 1, mejor: mejor(e.racha + 1), ultimo: hoy, descanso: e.descanso };
  const ayer = sumaDias(hoy, -1);
  if (brecha === 2 && hayDescanso(e.descanso, ayer)) return { racha: e.racha + 1, mejor: mejor(e.racha + 1), ultimo: hoy, descanso: ayer };
  return { racha: 1, mejor: mejor(1), ultimo: hoy, descanso: e.descanso };
}

/** La racha que sigue viva hoy (0 si ya se rompió). Con el día de ayer sin contar, todavía hay tiempo hasta que acabe hoy. */
export function rachaViva(e: EstadoRacha, hoy: string): number {
  if (e.ultimo === null || e.racha <= 0) return 0;
  const brecha = restaDias(hoy, e.ultimo);
  if (Number.isNaN(brecha) || brecha < 0) return e.racha;
  if (brecha <= 1) return e.racha;
  if (brecha === 2 && hayDescanso(e.descanso, sumaDias(hoy, -1))) return e.racha;
  return 0;
}

/* ───────── los niveles ───────── */

export interface Nivel {
  /** Con cuántos días seguidos se llega. */
  desde: number;
  nombre: string;
  /** Lo que dice Boti al llegar. */
  texto: string;
}

export const NIVELES: readonly Nivel[] = [
  { desde: 1, nombre: 'Arrancando', texto: '¡Empezaste! Un día más y vas por buen camino.' },
  { desde: 3, nombre: 'Al día', texto: '¡Tu negocio ya tiene el sello «Al día»! Tus clientes lo ven.' },
  { desde: 7, nombre: 'Constante', texto: '¡Una semana seguida! Tus clientes saben que pueden confiar en ti.' },
  { desde: 14, nombre: 'Confiable', texto: '¡Dos semanas! Tu negocio es de los más confiables.' },
  { desde: 30, nombre: 'De toda confianza', texto: '¡Un mes completo! Eres un negocio de toda confianza.' },
];

/** El nivel que le toca a una racha (`null` sin racha). */
export function nivelDe(racha: number): Nivel | null {
  let n: Nivel | null = null;
  for (const x of NIVELES) if (racha >= x.desde) n = x;
  return n;
}

export const siguienteNivel = (racha: number): Nivel | null => NIVELES.find((x) => x.desde > racha) ?? null;

/** Si al pasar de una racha a otra se llegó a un nivel nuevo, cuál. */
export function nivelNuevo(antes: number, ahora: number): Nivel | null {
  const a = nivelDe(antes);
  const b = nivelDe(ahora);
  return b && (!a || b.desde > a.desde) ? b : null;
}

/* ───────── lo que ve el comerciante ───────── */

export type Situacion = 'sin-racha' | 'hoy-listo' | 'falta-hoy' | 'descanso';

export interface VistaRacha {
  racha: number;
  mejor: number;
  situacion: Situacion;
  nivel: Nivel | null;
  siguiente: Nivel | null;
  /** Cuántos días faltan para el siguiente nivel (0 si ya tiene el más alto). */
  faltan: number;
  /** De 0 a 1: qué tanto lleva hacia el siguiente nivel. */
  avance: number;
  /** Lo que Boti le dice. */
  mensaje: string;
}

export function vistaDeRacha(e: EstadoRacha, hoy: string): VistaRacha {
  const racha = rachaViva(e, hoy);
  const brecha = e.ultimo === null ? NaN : restaDias(hoy, e.ultimo);
  const situacion: Situacion = racha === 0 ? 'sin-racha' : brecha <= 0 ? 'hoy-listo' : brecha === 1 ? 'falta-hoy' : 'descanso';
  const nivel = nivelDe(racha);
  const siguiente = siguienteNivel(racha);
  const base = nivel?.desde ?? 0;
  const avance = siguiente ? Math.min(1, Math.max(0, (racha - base) / (siguiente.desde - base))) : 1;
  const dias = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;
  const mensaje =
    situacion === 'sin-racha'
      ? e.mejor > 0
        ? `Tu racha anterior llegó a ${dias(e.mejor)}. Hoy puedes empezar otra: cambia un producto o toca «Hoy todo sigue igual».`
        : 'Cambia un producto, publica un aviso o toca «Hoy todo sigue igual» y empiezas tu racha.'
      : situacion === 'hoy-listo'
        ? `¡Hoy ya cuenta! Llevas ${dias(racha)} seguidos.`
        : situacion === 'falta-hoy'
          ? `Tu racha de ${dias(racha)} sigue viva. Actualiza algo hoy para sumar un día.`
          : `Ayer fue tu día de descanso: tu racha de ${dias(racha)} sigue viva si actualizas algo hoy.`;
  return { racha, mejor: Math.max(e.mejor, racha), situacion, nivel, siguiente, faltan: siguiente ? Math.max(0, siguiente.desde - racha) : 0, avance, mensaje };
}

export interface DiaDeLaSemana {
  dia: string;
  letra: string;
  hecho: boolean;
  descanso: boolean;
  hoy: boolean;
}

/**
 * Los últimos 7 días terminando en hoy, para dibujar la semana. `dias` son los días que la base de datos tiene como «al día»;
 * si no se pudieron leer (sin internet), se arman con lo que se sabe de la racha.
 */
export function semanaDe(e: EstadoRacha, hoy: string, dias: readonly string[] | null): DiaDeLaSemana[] {
  const hechos = new Set(dias ?? diasDeRacha(e, hoy, 7));
  return Array.from({ length: 7 }, (_, i) => {
    const dia = sumaDias(hoy, i - 6);
    return { dia, letra: letraDeDia(dia), hecho: hechos.has(dia), descanso: e.descanso === dia && !hechos.has(dia), hoy: dia === hoy };
  });
}

/** Los días que se cuentan en la racha viva, de lo que se sabe (sin internet): el último y hacia atrás, saltando el día de descanso. */
export function diasDeRacha(e: EstadoRacha, hoy: string, maximo = 7): string[] {
  const viva = rachaViva(e, hoy);
  if (viva === 0 || e.ultimo === null) return [];
  const salida: string[] = [];
  let d = e.ultimo;
  while (salida.length < Math.min(viva, maximo)) {
    if (d === e.descanso) {
      d = sumaDias(d, -1);
      continue;
    }
    salida.push(d);
    d = sumaDias(d, -1);
  }
  return salida;
}

/* ───────── lo que ven los clientes ───────── */

export interface Sello {
  dias: number;
  nivel: Nivel;
  /** «hoy», «ayer» o «» (la racha está viva por el día de descanso). */
  cuando: 'hoy' | 'ayer' | '';
}

/** El sello «Al día» de un negocio (`null` si todavía no lo tiene o se le rompió la racha). */
export function selloDe(e: EstadoRacha, hoy: string): Sello | null {
  const dias = rachaViva(e, hoy);
  if (dias < DIAS_PARA_SELLO || e.ultimo === null) return null;
  const nivel = nivelDe(dias);
  if (!nivel) return null;
  const brecha = restaDias(hoy, e.ultimo);
  return { dias, nivel, cuando: brecha <= 0 ? 'hoy' : brecha === 1 ? 'ayer' : '' };
}

/** Lo que dice el sello para los clientes. */
export function textoDeSello(s: Sello): string {
  const cuando = s.cuando === 'hoy' ? ' · actualizado hoy' : s.cuando === 'ayer' ? ' · actualizado ayer' : '';
  return `Lleva ${s.dias} días seguidos con su lista al día${cuando}`;
}

/* ───────── lo que llega de la base de datos ───────── */

const entero = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(Math.floor(v), 100_000) : 0);
const dia = (v: unknown): string | null => (typeof v === 'string' && !Number.isNaN(numeroDeDia(v.slice(0, 10))) ? v.slice(0, 10) : null);

/** Lee las columnas del negocio (pueden faltar si la base de datos es de una versión anterior: entonces no hay racha). */
export function estadoDeFila(f: { racha_dias?: unknown; racha_mejor?: unknown; racha_ultimo?: unknown; racha_descanso?: unknown } | null | undefined): EstadoRacha {
  if (!f) return RACHA_VACIA;
  const racha = entero(f.racha_dias);
  return { racha, mejor: Math.max(entero(f.racha_mejor), racha), ultimo: dia(f.racha_ultimo), descanso: dia(f.racha_descanso) };
}
