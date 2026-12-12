import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import { completarEntradaGoogleWeb } from '../lib/google';
import { useStore } from '../store';

/**
 * Web: cuando la persona termina en Google, la página vuelve a abrirse con un código en la dirección. Aquí se cambia ese código
 * por la sesión (una sola vez), se limpia la dirección y se lleva a la persona a su pantalla (un comerciante nuevo, a registrar su
 * negocio). No dibuja nada y en el teléfono no hace nada.
 * Autor: José David Pérez Miguel
 */
export function RetornoGoogleWeb() {
  const { terminarEntradaGoogle, avisar } = useStore();
  const hecho = useRef(false);
  // Siempre la última versión de estas funciones, sin volver a correr el efecto
  const fin = useRef(terminarEntradaGoogle);
  const decir = useRef(avisar);
  useEffect(() => {
    fin.current = terminarEntradaGoogle;
    decir.current = avisar;
  }, [terminarEntradaGoogle, avisar]);

  useEffect(() => {
    if (Platform.OS !== 'web' || hecho.current) return;
    hecho.current = true;
    void (async () => {
      const r = await completarEntradaGoogleWeb();
      if (!r) return;
      if (!r.ok) {
        // Si la persona tocó «Cancelar» en Google no hay nada que decirle
        if (!r.cancelado && r.texto) decir.current(r.texto);
        return;
      }
      const err = await fin.current(r.acceso, r.refresco);
      if (err) {
        decir.current(err);
        return;
      }
      router.replace(r.rol === 'comerciante' ? '/abrir-negocio' : '/');
    })();
  }, []);

  return null;
}
