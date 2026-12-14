import * as TaskManager from 'expo-task-manager';
import { responderDesdeAviso } from './responderAviso';
import { TAREA_DE_AVISOS } from './respuestaLogica';

/**
 * La tarea que despierta la app (aunque esté cerrada) para mandar lo que la persona escribió en el botón «Responder» de un
 * aviso. Android le entrega a la tarea cada aviso que llega y cada botón que se toca; aquí solo se atiende «Responder».
 *
 * Tiene que definirse AL CARGAR (no dentro de una pantalla): por eso la importa `index.js`, el primer archivo que corre. La
 * tarea se registra en `avisosTelefono.ts` (`prepararModulo`). En la web hay otro archivo vacío (`tareaDeAvisos.web.ts`).
 * Autor: José David Pérez Miguel
 */

try {
  TaskManager.defineTask(TAREA_DE_AVISOS, async ({ data }) => {
    try {
      await responderDesdeAviso(data);
    } catch {
      // una respuesta que no salió no debe tumbar nada: la persona recibe un aviso que lo dice
    }
  });
} catch {
  // sin la tarea, «Responder» solo funciona con la app abierta
}
