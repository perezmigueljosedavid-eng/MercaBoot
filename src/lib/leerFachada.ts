import { FunctionsHttpError } from '@supabase/supabase-js';
import { interpretarConsejosIA, mensajeDeAsesor, type ResultadoAsesor } from './asesor';
import { supabase } from './supabase';

/**
 * «Asesor de tu negocio»: manda la foto del frente (o del mostrador) del negocio a la función «asesor-negocio» del servidor.
 * La foto se toma y se reduce igual que la de «Desde una foto» (ver `leerFoto.ts`). La llave de la IA nunca está en la app, y la foto
 * no se guarda en ningún lado: solo viaja a revisarse.
 * Autor: José David Pérez Miguel
 */

export { tomarFotoDeLista as tomarFotoDelNegocio, type OrigenDeFoto } from './leerFoto';

export type EnfoqueDeFoto = 'fachada' | 'interior';

/** La función espera hasta 60 s a la IA; la app espera un poco más. */
const ESPERA_MS = 70_000;

/** Manda la foto a revisar. Nunca lanza un error: devuelve el motivo (ya explicado en español) si no se pudo. */
export async function pedirConsejosDeFoto(base64: string, enfoque: EnfoqueDeFoto, giro: string): Promise<ResultadoAsesor> {
  const { data: sesion } = await supabase.auth.getSession();
  if (!sesion.session) return { ok: false, motivo: 'sin_sesion', mensaje: mensajeDeAsesor('sin_sesion') };
  try {
    const { data, error } = await supabase.functions.invoke('asesor-negocio', { body: { imagen: base64, enfoque, giro }, timeout: ESPERA_MS });
    if (error) {
      if (error instanceof FunctionsHttpError) {
        // La función contestó con un error (límite, IA no activada…): el motivo viene en el cuerpo
        try {
          return interpretarConsejosIA(await error.context.json());
        } catch {
          return interpretarConsejosIA(null);
        }
      }
      return interpretarConsejosIA(null);
    }
    return interpretarConsejosIA(data);
  } catch {
    return interpretarConsejosIA(null);
  }
}
