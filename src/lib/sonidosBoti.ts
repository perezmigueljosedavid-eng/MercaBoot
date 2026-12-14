import type { SonidoBoti } from './boti';

/**
 * Qué sonido hace Boti cada vez que lo tocan. Los sonidos de siempre se mezclan con los nuevos (campanitas, burbujas, una
 * cajita de música…), todos suaves y en notas que siempre combinan entre sí, para que no suene igual dos veces seguidas.
 * Aparte del resto de la pantalla de Boti para poder probarlo solo.
 * Autor: José David Pérez Miguel
 */

/** Los sonidos nuevos, pensados para sonar «cute». */
export const SONIDOS_CUTE = ['campanita', 'burbuja', 'gotita', 'estrella', 'corazon', 'arcoiris', 'marimba', 'cajita'] as const satisfies readonly SonidoBoti[];

/** Más sonidos para los toques: pops, un resorte, tintines, chispas, un silbidito y un «tan-tan». */
export const SONIDOS_VARIOS = ['pop1', 'pop2', 'pop3', 'pop4', 'boing', 'plink', 'tintin', 'chispa', 'silbido', 'tada'] as const satisfies readonly SonidoBoti[];

/** Los sonidos de las emociones nuevas: risa, duda, lengua, susto, mareo, beso, orgullo, ánimo, aburrimiento y fuerza. */
export const SONIDOS_EMOCIONES_NUEVAS = ['jajaja', 'hmm', 'lengua', 'susto', 'mareo', 'beso', 'orgullo', 'animo', 'suspiro', 'fuerte'] as const satisfies readonly SonidoBoti[];

/** Cuando Boti saluda con las manos arriba, cada toque suena distinto, en este orden (y vuelve a empezar). */
export const CICLO_SALUDO: readonly SonidoBoti[] = [
  'toque',
  'burbuja',
  'risa',
  'campanita',
  'pop1',
  'gotita',
  'marimba',
  'tintin',
  'estrella',
  'boing',
  'corazon',
  'pop3',
  'cajita',
  'plink',
  'arcoiris',
  'chispa',
  'pop2',
  'silbido',
];

/** De donde salen los sonidos extra de los toques: los «cute» de siempre y los de más variedad, mezclados para no sonar igual. */
const SONIDOS_EXTRA: readonly SonidoBoti[] = [
  'campanita',
  'pop1',
  'burbuja',
  'tintin',
  'gotita',
  'boing',
  'estrella',
  'pop3',
  'corazon',
  'chispa',
  'marimba',
  'plink',
  'cajita',
  'pop2',
  'arcoiris',
  'silbido',
  'pop4',
  'tada',
];

/**
 * @param toques cuántas veces lo han tocado (1 el primero)
 * @param sonidoPose el sonido del objeto que trae puesto (la lupa, el megáfono…)
 */
export function sonidoDeToque(opciones: { dormido: boolean; saludando: boolean; toques: number; sonidoPose: SonidoBoti }): SonidoBoti {
  const { dormido, saludando, toques, sonidoPose } = opciones;
  if (dormido) return 'dormir';
  const n = Math.max(0, toques - 1);
  if (saludando) return CICLO_SALUDO[n % CICLO_SALUDO.length];
  // Con un objeto puesto suena lo suyo; un toque sí y otro no le acompaña un sonidito distinto (nunca el mismo dos veces seguidas).
  return n % 2 === 1 ? SONIDOS_EXTRA[Math.floor(n / 2) % SONIDOS_EXTRA.length] : sonidoPose;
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

/** Los instrumentos extra para las notas del juego (los «regalitos de Boti»): cada uno trae las mismas ocho notas. */
export const PAQUETES_DE_NOTAS = {
  cajita: ['cajita1', 'cajita2', 'cajita3', 'cajita4', 'cajita5', 'cajita6', 'cajita7', 'cajita8'],
  campanas: ['campanas1', 'campanas2', 'campanas3', 'campanas4', 'campanas5', 'campanas6', 'campanas7', 'campanas8'],
  arpa: ['arpa1', 'arpa2', 'arpa3', 'arpa4', 'arpa5', 'arpa6', 'arpa7', 'arpa8'],
  burbujas: ['burbujas1', 'burbujas2', 'burbujas3', 'burbujas4', 'burbujas5', 'burbujas6', 'burbujas7', 'burbujas8'],
} as const satisfies Record<string, readonly SonidoBoti[]>;

export type PaqueteDeNotas = keyof typeof PAQUETES_DE_NOTAS;

/**
 * Igual que `notaDeRacha`, pero con el instrumento que la persona eligió en sus regalitos. Con `null` (o un nombre que no
 * existe) suenan las notas de siempre, así que nunca falla.
 */
export function notaDePaquete(paquete: string | null | undefined, racha: number): SonidoBoti {
  const base = notaDeRacha(racha);
  if (!paquete || !Object.prototype.hasOwnProperty.call(PAQUETES_DE_NOTAS, paquete)) return base;
  const i = NOTAS_JUEGO.indexOf(base as (typeof NOTAS_JUEGO)[number]);
  return PAQUETES_DE_NOTAS[paquete as PaqueteDeNotas][i];
}
