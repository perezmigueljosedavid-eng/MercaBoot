import type { RecetaVista } from './vista';

/**
 * Reportar una receta que escribió la IA («Ideas para cocinar»).
 *
 * Google Play pide que toda app que genera contenido con IA deje reportarlo dentro de la app, sin salir de ella. Aquí viven los
 * motivos que se ofrecen y el texto que se guarda con el reporte; el envío está en lib/seguridad.ts y la tabla en
 * supabase/actualizacion-v2-reportes-ia.sql (quien administra Mercaboot los revisa; ver docs/MODERACION.md).
 *
 * Este archivo no usa nada de React Native ni de Supabase, para poder probarlo solo.
 * Autor: José David Pérez Miguel
 */

/** Los mismos motivos que acepta la base de datos (la prueba pruebas/reportes-ia.test.mjs lo comprueba). */
export type MotivoRecetaIA = 'peligrosa' | 'incorrecta' | 'inapropiado' | 'ofensivo' | 'otro';

/** Los motivos que se ofrecen al reportar una receta, con una frase sencilla que explica cada uno. */
export const MOTIVOS_RECETA_IA: { clave: MotivoRecetaIA; etiqueta: string; ayuda: string }[] = [
  { clave: 'peligrosa', etiqueta: 'Podría hacer daño', ayuda: 'Cosas que no se comen, cantidades peligrosas o carne y huevo mal cocidos' },
  { clave: 'incorrecta', etiqueta: 'Está mal o no tiene sentido', ayuda: 'Pasos que no cuadran, ingredientes que no van o no es el platillo' },
  { clave: 'inapropiado', etiqueta: 'Contenido inapropiado', ayuda: 'Cosas sexuales, violentas o que no deben estar aquí' },
  { clave: 'ofensivo', etiqueta: 'Insultos o discriminación', ayuda: 'Groserías o ataques a alguien' },
  { clave: 'otro', etiqueta: 'Otro motivo', ayuda: 'Cuéntanos qué pasó' },
];

/** Lo máximo que se guarda de la receta con el reporte (la base de datos acepta lo mismo). */
export const MAX_CONTENIDO_REPORTE = 2000;

/** La receta en una sola línea: lo que se guarda con el reporte para que quien lo revisa vea lo que la persona vio. */
export function textoDeReceta(r: Pick<RecetaVista, 'nombre' | 'ing' | 'pasos' | 'tip' | 'aviso'>): string {
  const partes = [r.nombre, `Ingredientes: ${r.ing.map((i) => i.txt).join('; ')}`, `Pasos: ${r.pasos.map((p, k) => `${k + 1}) ${p}`).join(' ')}`];
  if (r.tip) partes.push(`Consejo: ${r.tip}`);
  if (r.aviso) partes.push(`Aviso: ${r.aviso}`);
  return partes.join('. ').replace(/\s+/g, ' ').trim().slice(0, MAX_CONTENIDO_REPORTE);
}
