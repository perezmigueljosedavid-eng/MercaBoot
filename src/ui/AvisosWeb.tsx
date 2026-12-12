import { useEffect, useRef } from 'react';
import { usePathname } from 'expo-router';
import { avisosSonDelNavegador, leerLocal, rutaQueSeVe } from '../lib/avisosTelefono';
import { mostrarAvisoWeb, paginaALaVista, permisoWeb } from '../lib/avisosWeb';
import {
  calcularAvisosWeb,
  filtrarPorPreferencias,
  leerPreferencias,
  PREFERENCIAS_POR_OMISION,
  textoDeAvisoEnPantalla,
  type FotoDeDatos,
  type PreferenciasAvisos,
} from '../lib/avisosWebLogica';
import { supabase } from '../lib/supabase';
import { useStore } from '../store';

/**
 * Avisos del navegador (versión web): mientras la página esté abierta, avisa cuando llega un mensaje, un pedido nuevo o
 * cambiado, o un aviso de una tienda que la persona sigue.
 *  · Si la persona NO está mirando la página (otra pestaña u otra ventana): sale un aviso del navegador, siempre que haya
 *    prendido los avisos en Perfil → Avisos.
 *  · Si la está mirando pero en otra pantalla: sale el aviso corto de siempre, abajo, dentro de la app.
 *  · Si ya está viendo esa misma conversación o pedido: no se avisa.
 * Respeta las opciones de Perfil → Avisos (mensajes, pedidos, tiendas favoritas y no molestar de noche).
 * No dibuja nada y en el teléfono no hace nada.
 * Autor: José David Pérez Miguel
 */
export function AvisosWeb() {
  const { s, cuenta, favoritos, avisar } = useStore();
  const ruta = usePathname();
  const uid = cuenta?.id ?? null;
  const anterior = useRef<FotoDeDatos | null>(null);
  const desde = useRef(0);
  const yaDichos = useRef(new Set<string>());
  const prefs = useRef<{ valor: PreferenciasAvisos; leidoEn: number; de: string | null }>({ valor: PREFERENCIAS_POR_OMISION, leidoEn: 0, de: null });
  const rutaRef = useRef(ruta);
  const avisarRef = useRef(avisar);
  useEffect(() => {
    rutaRef.current = ruta;
    avisarRef.current = avisar;
  }, [ruta, avisar]);

  // Al cambiar de cuenta se empieza de cero: lo que ya había no se avisa.
  useEffect(() => {
    anterior.current = null;
    yaDichos.current = new Set();
    prefs.current = { valor: PREFERENCIAS_POR_OMISION, leidoEn: 0, de: null };
    desde.current = Date.now();
  }, [uid]);

  useEffect(() => {
    if (!avisosSonDelNavegador || !uid) return;
    const foto: FotoDeDatos = {
      conversaciones: s.conversaciones,
      avisos: s.avisos,
      negocios: s.negocios.map((n) => ({ id: n.id, nombre: n.nombre, duenoId: n.duenoId })),
      favoritos,
    };
    const antes = anterior.current;
    anterior.current = foto;
    const nuevos = calcularAvisosWeb(antes, foto, uid, desde.current).filter((a) => !yaDichos.current.has(a.clave));
    if (!nuevos.length) return;
    for (const a of nuevos) yaDichos.current.add(a.clave);

    void (async () => {
      // Las opciones de la persona (se vuelven a leer cada minuto, por si las cambió en otro equipo)
      if (prefs.current.de !== uid || Date.now() - prefs.current.leidoEn > 60_000) {
        try {
          const { data } = await supabase.from('preferencias_notificacion').select('mensajes,pedidos,avisos,silencio').eq('usuario_id', uid).maybeSingle();
          prefs.current = { valor: leerPreferencias(data), leidoEn: Date.now(), de: uid };
        } catch {
          prefs.current = { ...prefs.current, leidoEn: Date.now(), de: uid };
        }
      }
      const quiere = filtrarPorPreferencias(nuevos, prefs.current.valor, new Date());
      if (!quiere.length) return;
      const local = await leerLocal();
      const del = local.activo && permisoWeb() === 'concedido';
      for (const a of quiere.slice(0, 3)) {
        // Ya está viendo esa misma pantalla: no hace falta avisar
        const viendola = rutaQueSeVe() !== '' && (a.ruta === rutaRef.current || rutaRef.current.startsWith(a.ruta));
        if (paginaALaVista()) {
          if (!viendola) avisarRef.current(textoDeAvisoEnPantalla(a));
        } else if (del) {
          await mostrarAvisoWeb({ titulo: a.titulo, cuerpo: a.cuerpo, ruta: a.ruta, etiqueta: a.clave });
        }
      }
    })();
  }, [s.conversaciones, s.avisos, s.negocios, favoritos, uid]);

  return null;
}
