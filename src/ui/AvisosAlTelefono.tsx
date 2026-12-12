import { useEffect, useRef } from 'react';
import { usePathname } from 'expo-router';
import { activarAvisos, avisosDisponibles, avisosSonDelNavegador, escucharAvisos, fijarRutaActual, leerLocal, marcarPreguntado, registrarSiEstaActivo } from '../lib/avisosTelefono';
import { useStore } from '../store';

/**
 * Lo que hace funcionar los avisos al teléfono mientras la sesión está abierta (no dibuja nada en pantalla):
 *  · escucha cuando la persona toca un aviso y abre el chat o el pedido;
 *  · mantiene al día el «código» de este teléfono en la base de datos;
 *  · (Android) la primera vez que entra, pide solo el permiso de Android para mostrar avisos (como WhatsApp), sin pantallas ni botones
 *    de por medio. Si dice que no, no se le vuelve a insistir; lo puede cambiar en Perfil → Avisos al teléfono.
 * Si el APK se armó sin Firebase, no hace nada.
 * Autor: José David Pérez Miguel
 */
export function AvisosAlTelefono() {
  const { cuenta, avisar } = useStore();
  const ruta = usePathname();
  const uid = cuenta?.id ?? null;
  // «avisar» puede ser otra función en cada pantalla: se guarda aparte para que el temporizador no se reinicie
  const avisarRef = useRef(avisar);
  useEffect(() => {
    avisarRef.current = avisar;
  }, [avisar]);
  // El permiso se pide en las pantallas principales, nunca a mitad de un chat o de un pedido
  const enInicio = /^\/(cliente|comerciante)(\/|$)/.test(ruta);

  useEffect(() => {
    fijarRutaActual(ruta);
  }, [ruta]);

  useEffect(() => {
    if (!uid || !avisosDisponibles()) return;
    const dejar = escucharAvisos();
    void registrarSiEstaActivo();
    return dejar;
  }, [uid]);

  useEffect(() => {
    // En la web el navegador no deja pedir el permiso solo: se activa con el interruptor de Perfil → Avisos.
    if (!uid || !enInicio || !avisosDisponibles() || avisosSonDelNavegador) return;
    let vivo = true;
    const espera = setTimeout(() => {
      void (async () => {
        const l = await leerLocal();
        if (!vivo || l.activo || l.preguntadoAuto) return;
        await marcarPreguntado();
        const r = await activarAvisos();
        if (!vivo) return;
        if (r === 'ok') avisarRef.current('Listo: te avisaremos en este teléfono.');
        else if (r === 'sin-permiso') avisarRef.current('No se activaron los avisos. Puedes activarlos en Perfil → Avisos al teléfono.');
      })();
    }, 1800);
    return () => {
      vivo = false;
      clearTimeout(espera);
    };
  }, [uid, enInicio]);

  return null;
}
