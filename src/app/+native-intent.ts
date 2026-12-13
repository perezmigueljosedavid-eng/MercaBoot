import { esRegresoDeGoogle } from '../lib/retornoGoogle';

/**
 * Enlaces que abren la app (mercaboot://…) antes de que el enrutador los convierta en una pantalla.
 *
 * El regreso de Google (mercaboot://entrada-google?code=…) no es una pantalla: lo lee `pedirSesionDeGoogle` cuando el navegador se
 * cierra. Si el enrutador también intentara abrirlo, no encontraría esa ruta y a los pocos segundos de elegir la cuenta saldría
 * «No encontramos esa página» (la lupa verde). Aquí se ignora: con la app abierta no pasa nada y, si el teléfono tuvo que volver a
 * arrancar la app por ese enlace, empieza en la bienvenida. Cualquier otro enlace (un negocio, un pedido…) sigue su camino.
 *
 * Nunca debe lanzar un error: si algo raro pasa, deja pasar la dirección tal cual.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  try {
    if (esRegresoDeGoogle(path)) return initial ? '/' : null;
    return path;
  } catch {
    return path;
  }
}
