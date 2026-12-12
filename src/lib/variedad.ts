import type { EmocionBoti } from '../ui/Boti';
import type { SonidoBoti } from './boti';

/**
 * Para que Boti no haga siempre lo mismo: baraja de la que se saca sin repetir hasta que se acaba, elegir algo distinto a lo
 * último que hizo, y «familias» de emociones y sonidos parecidos (una alegría puede ser un brinco, una risa o un guiño; una
 * campanita puede sonar como un tintín o un plink). Solo lógica, sin pantallas: se prueba con Node (`pruebas/variedad.test.mjs`).
 *
 * Autor: José David Pérez Miguel
 */

/** Un número al azar entre 0 y 1 (en las pruebas se manda uno fijo). */
export type Azar = () => number;

/** Un número entero al azar entre 0 y `n - 1`. */
const entre = (n: number, azar: Azar): number => Math.min(n - 1, Math.floor(azar() * n));

/** Revuelve una lista (sin tocar la original). */
export function barajar<T>(items: readonly T[], azar: Azar = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = entre(i + 1, azar);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Una baraja: va sacando todo lo que tiene, en orden al azar, y cuando se acaba la vuelve a revolver. Lo primero de la vuelta
 * nueva nunca es igual a lo último de la vuelta anterior, así que nunca sale lo mismo dos veces seguidas.
 */
export function crearMazo<T>(items: readonly T[], azar: Azar = Math.random): { sacar: () => T } {
  let resto: T[] = [];
  let ultimo: T | undefined;
  let hay = false;
  return {
    sacar: () => {
      if (items.length === 0) throw new Error('El mazo está vacío');
      if (resto.length === 0) {
        resto = barajar(items, azar);
        if (hay && items.length > 1 && resto[0] === ultimo) {
          const k = resto.findIndex((x) => x !== ultimo);
          [resto[0], resto[k]] = [resto[k], resto[0]];
        }
      }
      ultimo = resto.shift() as T;
      hay = true;
      return ultimo;
    },
  };
}

/** Elige una opción al azar que no sea la anterior (si solo hay una, esa). */
export function elegirDistinto<T>(opciones: readonly T[], anterior?: T, azar: Azar = Math.random): T {
  if (opciones.length === 0) throw new Error('No hay opciones');
  const otras = anterior === undefined ? opciones : opciones.filter((o) => o !== anterior);
  const lista = otras.length > 0 ? otras : opciones;
  return lista[entre(lista.length, azar)];
}

/* ───────── familias de emociones y de sonidos parecidos ───────── */

/**
 * Emociones que se sienten casi igual: al reaccionar, Boti puede elegir cualquiera de la familia en lugar de siempre la misma.
 * Cada familia guarda el mismo ánimo (las alegres no se vuelven tristes).
 */
export const FAMILIAS_EMOCION: Partial<Record<EmocionBoti, readonly EmocionBoti[]>> = {
  alegre: ['alegre', 'risa', 'animo', 'guino', 'brinco'],
  brinco: ['brinco', 'animo', 'risa', 'alegre'],
  celebra: ['celebra', 'orgullo', 'fuerte', 'baila'],
  baila: ['baila', 'celebra', 'risa'],
  guino: ['guino', 'lengua', 'beso', 'orgullo'],
  estrellas: ['estrellas', 'animo', 'orgullo'],
  enamorado: ['enamorado', 'beso', 'timido'],
  timido: ['timido', 'beso', 'enamorado'],
  antojo: ['antojo', 'estrellas', 'lengua'],
  sorpresa: ['sorpresa', 'susto', 'estrellas'],
  triste: ['triste', 'aburrido', 'ups'],
  ups: ['ups', 'susto', 'duda'],
  bostezo: ['bostezo', 'aburrido'],
};

/** Sonidos que combinan y se parecen: una campanita puede ser un tintín o un plink. */
export const FAMILIAS_SONIDO: Partial<Record<SonidoBoti, readonly SonidoBoti[]>> = {
  campanita: ['campanita', 'tintin', 'plink', 'chispa'],
  burbuja: ['burbuja', 'pop1', 'pop2', 'boing'],
  tienda: ['tienda', 'tintin', 'campanita'],
  mensaje: ['mensaje', 'pop3', 'pop4', 'pop2'],
  caja: ['caja', 'pop3', 'marimba'],
  carrito: ['carrito', 'pop1', 'plink'],
  oferta: ['oferta', 'chispa', 'tada'],
  pedido: ['pedido', 'tada', 'tintin'],
  manana: ['manana', 'silbido', 'campanita'],
  tarde: ['tarde', 'marimba', 'pop4'],
};

/** Una emoción parecida a la pedida (puede ser la misma), distinta a la última que hizo Boti si se puede. */
export function variarEmocion(e: EmocionBoti, anterior?: EmocionBoti, azar: Azar = Math.random): EmocionBoti {
  const familia = FAMILIAS_EMOCION[e];
  return familia ? elegirDistinto(familia, anterior, azar) : e;
}

/** Un sonido parecido al pedido (puede ser el mismo), distinto al último si se puede. */
export function variarSonido(s: SonidoBoti, anterior?: SonidoBoti, azar: Azar = Math.random): SonidoBoti {
  const familia = FAMILIAS_SONIDO[s];
  return familia ? elegirDistinto(familia, anterior, azar) : s;
}

/** Lo último que hizo Boti, para no repetirlo. */
export interface UltimaReaccion {
  emocion?: EmocionBoti;
  sonido?: SonidoBoti;
}

/**
 * Cambia una reacción (emoción + sonido) por otra parecida. Si el sonido no tiene familia (por ejemplo el «ups», que es solo de esa
 * emoción) y la emoción cambió, se deja el sonido propio de la emoción nueva (`sonido` sin valor).
 */
export function variarReaccion(r: { emocion: EmocionBoti; sonido?: SonidoBoti }, ultima: UltimaReaccion = {}, azar: Azar = Math.random): { emocion: EmocionBoti; sonido?: SonidoBoti } {
  const emocion = variarEmocion(r.emocion, ultima.emocion, azar);
  if (!r.sonido) return { emocion };
  if (emocion !== r.emocion && !FAMILIAS_SONIDO[r.sonido]) return { emocion };
  return { emocion, sonido: variarSonido(r.sonido, ultima.sonido, azar) };
}
