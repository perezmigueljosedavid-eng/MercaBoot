import type { Producto } from '../data/tipos';

/**
 * Productos en borrador: el comerciante los arma sin que sus clientes los vean y los publica cuando quiere.
 * La base de datos solo se los entrega a su dueño; aquí se separan para que la app muestre a los clientes únicamente lo publicado.
 * Autor: José David Pérez Miguel
 */

/** ¿Es un borrador? (si el dato falta, el producto está publicado) */
export const esBorrador = (p: Pick<Producto, 'borrador'>): boolean => p.borrador === true;

/** Lo que ve un cliente: solo lo publicado. */
export const soloPublicados = (lista: Producto[]): Producto[] => lista.filter((p) => !esBorrador(p));

/** Lo que solo ve el dueño: sus borradores. */
export const soloBorradores = (lista: Producto[]): Producto[] => lista.filter(esBorrador);

/** «1 borrador» / «3 borradores» */
export const textoBorradores = (n: number): string => `${n} ${n === 1 ? 'borrador' : 'borradores'}`;

/** Lo que se le pregunta al comerciante antes de publicar (los clientes lo ven al momento). */
export function textoPublicar(nombres: string[]): { titulo: string; texto: string } {
  if (nombres.length === 1) {
    return {
      titulo: `¿Publicar «${nombres[0]}»?`,
      texto: 'Tus clientes lo verán y podrán apartarlo de inmediato. Después ya no se puede volver a borrador (si lo quieres ocultar un rato, márcalo «Agotado»).',
    };
  }
  return {
    titulo: `¿Publicar ${nombres.length} productos?`,
    texto: 'Tus clientes los verán y podrán apartarlos de inmediato. Después ya no se pueden volver a borrador (si quieres ocultar alguno un rato, márcalo «Agotado»).',
  };
}

/** El aviso que sale cuando el negocio no tiene nada publicado pero sí borradores. */
export function avisoSinPublicados(publicados: number, borradores: number): string | null {
  if (publicados > 0 || borradores === 0) return null;
  return `Tus clientes todavía ven tu negocio sin productos: tienes ${textoBorradores(borradores)} sin publicar.`;
}
