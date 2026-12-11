import { norm } from './texto';

/**
 * Cuando alguien escribe «algo barato», «lo más cerca» o «quiero algo económico» no está nombrando un producto: está diciendo
 * CÓMO quiere ver los productos. Aquí se separa lo que describe (barato, cerca…) del producto que se busca (pollo, tortillas…),
 * para que la app ordene en vez de decir «nadie tiene publicado algo barato». Sin dependencias de la app, para poder probarlo solo.
 * Autor: José David Pérez Miguel
 */

export type OrdenDeseado = 'precio' | 'cerca' | 'estrellas';

/** Palabras que describen cómo se quiere ver lo que se busca (nunca son un producto). */
const POR_ORDEN: Record<string, OrdenDeseado> = {
  barato: 'precio', barata: 'precio', baratos: 'precio', baratas: 'precio', baratito: 'precio', baratita: 'precio', baratitos: 'precio', baratitas: 'precio',
  economico: 'precio', economica: 'precio', economicos: 'precio', economicas: 'precio', oferta: 'precio', ofertas: 'precio', descuento: 'precio', descuentos: 'precio',
  cerca: 'cerca', cercano: 'cerca', cercana: 'cerca', cercanos: 'cerca', cercanas: 'cerca',
  calificado: 'estrellas', calificada: 'estrellas', calificados: 'estrellas', calificadas: 'estrellas', recomendado: 'estrellas', recomendada: 'estrellas',
};
/** Palabras de relleno que acompañan a esas descripciones. Solo se quitan cuando no queda ningún producto. */
const RELLENO = new Set([
  'algo', 'quiero', 'busco', 'necesito', 'ocupo', 'dame', 'dime', 'ver', 'un', 'una', 'lo', 'los', 'las', 'el', 'la', 'mas', 'menos', 'mejor', 'mejores', 'muy', 'bien',
  'de', 'del', 'para', 'por', 'con', 'que', 'hay', 'me', 'mi', 'mis', 'hoy', 'ahora', 'tienda', 'tiendas', 'precio', 'precios', 'cuesta', 'cuestan', 'poco', 'dinero', 'bueno', 'buena', 'buen',
]);

export interface Intencion {
  /** Cómo quiere verlo (si lo dijo). */
  orden?: OrdenDeseado;
  /** El producto que busca, ya sin las palabras que describen. Vacío si solo dijo cómo lo quiere («algo barato»). */
  producto: string;
}

const palabrasDe = (texto: string) =>
  norm(texto)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

/** Separa «cómo lo quiere» de «qué busca». Si no hay ninguna palabra que describa, devuelve el texto igual. */
export function intencionDeBusqueda(texto: string): Intencion {
  const palabras = palabrasDe(texto);
  const ordenes = palabras.map((w) => POR_ORDEN[w]).filter((o): o is OrdenDeseado => !!o);
  if (!ordenes.length) return { producto: texto.trim() };
  const resto = palabras.filter((w) => !POR_ORDEN[w] && !RELLENO.has(w));
  // Quedó algún producto: se busca ese, con el orden que pidió. No quedó nada: solo dijo cómo lo quiere.
  // (Si hay un producto, se conservan sus palabras tal como las escribió: «pan de yema» sigue siendo «pan de yema».)
  const producto = resto.length ? quitarDescripciones(texto) : '';
  return { orden: ordenes[0], producto };
}

/** El texto sin las palabras que describen (barato, cerca…), con las demás tal como se escribieron. */
function quitarDescripciones(texto: string): string {
  return texto
    .split(/\s+/)
    .filter((w) => !POR_ORDEN[norm(w).replace(/[^a-z0-9]/g, '')])
    .join(' ')
    .trim();
}

/** ¿Lo escrito solo describe cómo se quiere ver (por ejemplo «algo barato») y no nombra ningún producto? */
export function soloDescribe(texto: string): boolean {
  const i = intencionDeBusqueda(texto);
  return !!i.orden && !i.producto;
}
