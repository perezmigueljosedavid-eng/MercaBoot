import AsyncStorage from '@react-native-async-storage/async-storage';
import { enviarRespuesta, leerRespuesta, type PasosDeRespuesta, type ResultadoRespuesta } from './respuestaLogica';
import { supabase } from './supabase';

/**
 * Contestar un mensaje desde el aviso del teléfono: aquí están los pasos de verdad (sesión, base de datos, bandeja de avisos).
 * Las decisiones (a qué chat va, en qué orden, qué pasa si falla) están en `respuestaLogica.ts`, que sí tiene pruebas.
 *
 * Se usa en dos lugares: cuando la app está abierta (el aviso llega al oyente de `avisosTelefono.ts`) y cuando está cerrada o
 * en segundo plano (la tarea de `tareaDeAvisos.ts` despierta la app solo para esto). Este archivo no importa pantallas ni
 * `expo-router`, así la app cerrada arranca lo mínimo.
 * Autor: José David Pérez Miguel
 */

const CLAVE_ATENDIDOS = 'mercaboot:avisos-respondidos';
const GUARDAR_ULTIMOS = 30;

/** Los avisos que ya se atendieron en esta vez que corre la app (sirve cuando Android avisa dos veces seguidas). */
const atendidosAhora = new Set<string>();

type Modulo = typeof import('expo-notifications');

function notificaciones(): Modulo | null {
  try {
    // Se carga aquí y no arriba para que, si algo falla con el módulo, la app siga abriendo.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications') as Modulo;
  } catch {
    return null;
  }
}

/** Marca el aviso como atendido (también en el teléfono, para que no se repita al abrir la app después). */
async function yaAtendido(aviso: string): Promise<boolean> {
  if (atendidosAhora.has(aviso)) return true;
  atendidosAhora.add(aviso);
  try {
    const bruto = await AsyncStorage.getItem(CLAVE_ATENDIDOS);
    const lista: unknown = bruto ? JSON.parse(bruto) : [];
    const ids = Array.isArray(lista) ? lista.filter((x): x is string => typeof x === 'string') : [];
    if (ids.includes(aviso)) return true;
    await AsyncStorage.setItem(CLAVE_ATENDIDOS, JSON.stringify([...ids, aviso].slice(-GUARDAR_ULTIMOS)));
  } catch {
    // sin guardarse, solo protege la memoria de esta vez
  }
  return false;
}

const pasos: PasosDeRespuesta = {
  async usuario() {
    // «getSession» renueva la sesión si ya había caducado (la app pudo pasar horas cerrada).
    const { data, error } = await supabase.auth.getSession();
    return error ? null : (data.session?.user.id ?? null);
  },

  async conversacionConNegocio(negocio, usuario) {
    const { data, error } = await supabase.from('conversaciones').select('id').eq('negocio_id', negocio).eq('cliente_id', usuario).maybeSingle();
    return error ? null : ((data as { id?: string } | null)?.id ?? null);
  },

  async guardar(conversacion, usuario, texto) {
    const { data, error } = await supabase.from('mensajes').insert({ conversacion_id: conversacion, autor_id: usuario, texto }).select('id').single();
    return error ? null : ((data as { id?: string } | null)?.id ?? null);
  },

  avisarAlOtro(mensaje) {
    // Igual que al escribir dentro de la app: la función del servidor avisa al teléfono de la otra persona. Nunca falla ni se espera.
    void (async () => {
      try {
        await supabase.functions.invoke('enviar-notificacion', { body: { tipo: 'mensaje', id: mensaje } });
      } catch {
        // el mensaje ya quedó guardado; solo faltó el aviso
      }
    })();
  },

  yaAtendido,

  async quitarAviso(aviso) {
    try {
      await notificaciones()?.dismissNotificationAsync(aviso);
    } catch {
      // si no se puede quitar, Android lo quita solo al tocarlo
    }
  },

  async mostrarAviso(titulo, cuerpo, ruta) {
    const N = notificaciones();
    if (!N) return;
    await N.scheduleNotificationAsync({
      content: { title: titulo, body: cuerpo, data: { ruta } },
      trigger: { channelId: 'mensajes' },
    });
  },
};

/**
 * Manda la respuesta escrita en un aviso. `carga` es lo que entrega Android al tocar «Responder». Devuelve `null` si no era
 * una respuesta (o venía vacía), y nunca falla.
 */
export async function responderDesdeAviso(carga: unknown): Promise<ResultadoRespuesta | null> {
  const r = leerRespuesta(carga);
  if (!r) return null;
  try {
    return await enviarRespuesta(pasos, r);
  } catch {
    return 'no_se_pudo';
  }
}
