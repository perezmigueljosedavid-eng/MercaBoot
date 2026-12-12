import type { SonidoBoti } from './boti';

/**
 * Qué sonido hace Boti cada vez que lo tocan. Los sonidos de siempre se mezclan con los nuevos (campanitas, burbujas, una
 * cajita de música…), todos suaves y en notas que siempre combinan entre sí, para que no suene igual dos veces seguidas.
 * Aparte del resto de la pantalla de Boti para poder probarlo solo.
 * Autor: José David Pérez Miguel
 */

/** Los sonidos nuevos, pensados para sonar «cute». */
export const SONIDOS_CUTE = ['campanita', 'burbuja', 'gotita', 'estrella', 'corazon', 'arcoiris', 'marimba', 'cajita'] as const satisfies readonly SonidoBoti[];

/** Cuando Boti saluda con las manos arriba, cada toque suena distinto, en este orden (y vuelve a empezar). */
export const CICLO_SALUDO: readonly SonidoBoti[] = ['toque', 'burbuja', 'risa', 'campanita', 'gotita', 'marimba', 'estrella', 'corazon', 'cajita', 'arcoiris'];

/**
 * @param toques cuántas veces lo han tocado (1 el primero)
 * @param sonidoPose el sonido del objeto que trae puesto (la lupa, el megáfono…)
 */
export function sonidoDeToque(opciones: { dormido: boolean; saludando: boolean; toques: number; sonidoPose: SonidoBoti }): SonidoBoti {
  const { dormido, saludando, toques, sonidoPose } = opciones;
  if (dormido) return 'dormir';
  const n = Math.max(0, toques - 1);
  if (saludando) return CICLO_SALUDO[n % CICLO_SALUDO.length];
  // Con un objeto puesto suena lo suyo; de vez en cuando (uno de cada tres toques) le acompaña un sonidito nuevo.
  return n % 3 === 2 ? SONIDOS_CUTE[Math.floor(n / 3) % SONIDOS_CUTE.length] : sonidoPose;
}


/** Los sonidos que acompañan lo que pasa a su alrededor: la hora del día, el carrito, los pedidos, los mensajes y la señal. */
export const SONIDOS_ENTORNO = ['manana', 'tarde', 'noche', 'carrito', 'pedido', 'mensaje', 'ups', 'conectado', 'sinsenal', 'tienda', 'oferta'] as const satisfies readonly SonidoBoti[];

/** Las ocho notas del juego «Boti al vuelo»: do, re, mi, sol, la, do, re, mi (siempre combinan). */
export const NOTAS_JUEGO = ['nota1', 'nota2', 'nota3', 'nota4', 'nota5', 'nota6', 'nota7', 'nota8'] as const satisfies readonly SonidoBoti[];

/** Los demás sonidos del juego: la estrella dorada, el golpe de una nube, el final, el récord y subir de nivel. */
export const SONIDOS_JUEGO = ['dorado', 'golpe', 'fin', 'record', 'nivel'] as const satisfies readonly SonidoBoti[];

/**
 * La nota que suena al atrapar algo, según cuántas cosas lleva seguidas (la racha): cada una suena más alta que la anterior
 * hasta la nota más aguda y luego baja y vuelve a subir, así una racha larga se oye como una melodía y no como un pitido.
 */
export function notaDeRacha(racha: number): SonidoBoti {
  const n = Math.max(0, Math.floor(racha));
  const ciclo = NOTAS_JUEGO.length * 2 - 2; // 0..7 y de regreso 6..1
  const i = n % ciclo;
  return NOTAS_JUEGO[i < NOTAS_JUEGO.length ? i : ciclo - i];
}
