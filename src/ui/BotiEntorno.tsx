import { useCallback, useEffect, useRef } from 'react';
import { useSegments } from 'expo-router';
import { claveDePantalla, SIN_COMPANIA } from '../data/botiConsejos';
import { useBoti } from '../lib/boti';
import {
  cambioDeRed,
  eventosDePedidos,
  elegirSugerencia,
  ESPERAS,
  fotoDeChats,
  fotoDePedidos,
  llegoMensaje,
  puedeReaccionarAlLlegar,
  reaccionDeAviso,
  reaccionDeEntrada,
  REACCION_DE_PEDIDO,
  seAgregoAlCarrito,
  sugerenciasPara,
  totalDelCarrito,
  type ContextoBoti,
  type Reaccion,
} from '../lib/botiEntorno';
import { enOaxaca } from '../lib/horario';
import { variarReaccion, type UltimaReaccion } from '../lib/variedad';
import { useUbicacion } from '../lib/ubicacion';
import { useStore } from '../store';

/**
 * Boti vive lo que pasa a su alrededor: llega a una pantalla y reacciona, agregas algo al carrito y brinca, te contestan un
 * mensaje y suena, cambia tu pedido y lo celebra, se va la señal y se pone triste. Además, de vez en cuando te ayuda y te
 * recomienda algo según la hora, la pantalla y tus datos (con un botón para ir directo). No dibuja nada: solo le pide cosas a
 * Boti (una emoción, un sonido o un globo). La lógica de qué sentir y qué decir está en `src/lib/botiEntorno.ts`.
 *
 * Cada persona decide: «Boti activo», «Que me acompañe», «Sonidos suaves» y «Consejos» (Perfil → Boti) lo apagan por partes.
 * Autor: José David Pérez Miguel
 */
export function BotiEntorno() {
  const { cuenta, negocio, s, carrito, pedidosPendientes, chatsSinLeer, estadoRed, aviso } = useStore();
  const { ajustes, mensaje, decir, emocionar, sonar } = useBoti();
  const { coords } = useUbicacion();
  const segmentos: string[] = useSegments();
  const clave = claveDePantalla(segmentos);
  const oculta = SIN_COMPANIA.has(segmentos[0] ?? '');
  const uid = cuenta?.id ?? null;
  const rol = cuenta?.rol;

  /* Lo último que se sabe, para leerlo sin volver a armar los relojes cada vez que algo cambia. */
  const ahoraRef = useRef({ ajustes, mensaje, clave, oculta, uid, rol, s, negocio, carrito, pedidosPendientes, chatsSinLeer, tieneUbicacion: !!coords });
  useEffect(() => {
    ahoraRef.current = { ajustes, mensaje, clave, oculta, uid, rol, s, negocio, carrito, pedidosPendientes, chatsSinLeer, tieneUbicacion: !!coords };
  });

  // Cuándo pasó cada cosa (para no cansar a la persona).
  const marcas = useRef({ montado: 0, sesion: 0, llegada: 0, ultimoGlobo: 0, ultimaEntrada: 0, ultimaReaccion: 0 });
  const entradas = useRef<Record<string, number>>({});
  // Lo último que hizo, para que la siguiente vez sea otra emoción o otro sonido parecido.
  const ultima = useRef<UltimaReaccion>({});
  const dichas = useRef<Record<string, number>>({});
  const primeraPantalla = useRef(true);
  // Cómo estaban las cosas la última vez, para ver qué cambió (en null = todavía no se sabía).
  const carritoAntes = useRef<number | null>(null);
  const pedidosAntes = useRef<Record<string, string> | null>(null);
  const chatsAntes = useRef<Record<string, number> | null>(null);
  const redAntes = useRef<string | null>(null);

  /** Una reacción suave: una emoción (si Boti acompaña) y su sonido (si los sonidos están prendidos). */
  const reaccionar = useCallback(
    (r: Reaccion) => {
      const { ajustes: aj } = ahoraRef.current;
      if (!aj.activo) return;
      const ahora = Date.now();
      if (ahora - marcas.current.ultimaReaccion < ESPERAS.entreReaccionesMs) return;
      marcas.current.ultimaReaccion = ahora;
      const v = variarReaccion(r, ultima.current);
      ultima.current = { emocion: v.emocion, sonido: v.sonido ?? ultima.current.sonido };
      if (aj.compania) emocionar(v.emocion, v.sonido ?? undefined);
      else if (v.sonido) sonar(v.sonido);
    },
    [emocionar, sonar],
  );

  // Al abrir la app y al cambiar de persona: se empieza de cero.
  useEffect(() => {
    const ahora = Date.now();
    if (!marcas.current.montado) marcas.current.montado = ahora;
    marcas.current.sesion = ahora;
    dichas.current = {};
    entradas.current = {};
    primeraPantalla.current = true;
    pedidosAntes.current = null;
    chatsAntes.current = null;
    carritoAntes.current = null;
  }, [uid]);

  /* ───── llegar a una pantalla ───── */
  useEffect(() => {
    const ahora = Date.now();
    marcas.current.llegada = ahora;
    if (!uid) return;
    // La primera pantalla de la sesión no reacciona: ahí Boti se presenta y saluda.
    if (primeraPantalla.current) {
      primeraPantalla.current = false;
      return;
    }
    if (oculta) return;
    if (!puedeReaccionarAlLlegar(clave, ahora, marcas.current.ultimaEntrada, entradas.current)) return;
    const r = reaccionDeEntrada(clave);
    if (!r) return;
    marcas.current.ultimaEntrada = ahora;
    entradas.current[clave] = ahora;
    reaccionar(r);
  }, [clave, oculta, uid, reaccionar]);

  /* ───── el carrito ───── */
  const totalCarrito = totalDelCarrito(carrito?.lineas);
  useEffect(() => {
    if (!uid) return;
    const antes = carritoAntes.current;
    carritoAntes.current = totalCarrito;
    if (Date.now() - marcas.current.sesion < ESPERAS.alEntrarMs) return;
    if (seAgregoAlCarrito(antes, totalCarrito)) reaccionar({ emocion: 'brinco', sonido: 'carrito' });
  }, [totalCarrito, uid, reaccionar]);

  /* ───── los pedidos ───── */
  useEffect(() => {
    if (!uid || !rol) return;
    const antes = pedidosAntes.current;
    pedidosAntes.current = fotoDePedidos(s.pedidos);
    if (Date.now() - marcas.current.sesion < ESPERAS.alEntrarMs) return;
    const [primero] = eventosDePedidos(antes, s.pedidos, rol);
    if (primero) reaccionar(REACCION_DE_PEDIDO[primero]);
  }, [s.pedidos, uid, rol, reaccionar]);

  /* ───── los mensajes ───── */
  useEffect(() => {
    if (!uid) return;
    const antes = chatsAntes.current;
    chatsAntes.current = fotoDeChats(s.conversaciones);
    if (Date.now() - marcas.current.sesion < ESPERAS.alEntrarMs) return;
    if (!llegoMensaje(antes, s.conversaciones, uid)) return;
    // Dentro de un chat solo suena; en otra pantalla, además se sorprende.
    if (oculta) {
      if (ahoraRef.current.ajustes.activo) sonar('mensaje');
    } else reaccionar({ emocion: 'sorpresa', sonido: 'mensaje' });
  }, [s.conversaciones, uid, oculta, reaccionar, sonar]);

  /* ───── los avisos pasajeros («Listo…», «No se pudo…») ───── */
  useEffect(() => {
    if (!uid || !aviso) return;
    const r = reaccionDeAviso(aviso);
    if (r) reaccionar(r);
  }, [aviso, uid, reaccionar]);

  /* ───── la señal: se fue o volvió ───── */
  useEffect(() => {
    const cambio = cambioDeRed(redAntes.current, estadoRed);
    redAntes.current = estadoRed;
    if (!cambio || !uid) return;
    // Lo que dice Boti cuando se va o vuelve la señal lo hace el compañero flotante (BotiCompania): aquí solo el sonido si no está.
    if (!ahoraRef.current.ajustes.compania && ahoraRef.current.ajustes.activo) sonar(cambio === 'se-fue' ? 'sinsenal' : 'conectado');
  }, [estadoRed, uid, sonar]);

  /* ───── ayuda y recomendaciones ───── */
  useEffect(() => {
    const reloj = setInterval(() => {
      const a = ahoraRef.current;
      const aj = a.ajustes;
      if (!a.uid || !a.rol || a.oculta || !aj.activo || !aj.compania || !aj.consejos || a.mensaje) return;
      const ahora = Date.now();
      const m = marcas.current;
      if (ahora - m.montado < ESPERAS.alAbrirMs || ahora - m.llegada < ESPERAS.alLlegarMs || ahora - m.ultimoGlobo < ESPERAS.entreGlobosMs) return;
      const ctx = armarContexto(a);
      if (!ctx) return;
      const sug = elegirSugerencia(sugerenciasPara(ctx), dichas.current, ahora);
      if (!sug) return;
      dichas.current[sug.id] = ahora;
      m.ultimoGlobo = ahora;
      const v = variarReaccion({ emocion: sug.emocion, sonido: sug.sonido }, ultima.current);
      ultima.current = { emocion: v.emocion, sonido: v.sonido ?? ultima.current.sonido };
      decir(sug.texto, { pose: sug.pose ?? 'saludo', emocion: v.emocion, sonido: v.sonido, ms: 8500, accion: sug.accion });
    }, 3000);
    return () => clearInterval(reloj);
  }, [decir]);

  return null;
}

type Ahora = {
  clave: string;
  rol: string | undefined;
  s: ReturnType<typeof useStore>['s'];
  negocio: ReturnType<typeof useStore>['negocio'];
  carrito: ReturnType<typeof useStore>['carrito'];
  pedidosPendientes: number;
  chatsSinLeer: number;
  tieneUbicacion: boolean;
  uid: string | null;
};

/** Junta lo que Boti sabe ahora mismo (solo lo que hace falta para recomendar). */
function armarContexto(a: Ahora): ContextoBoti | null {
  if (a.rol !== 'cliente' && a.rol !== 'comerciante') return null;
  const { min } = enOaxaca();
  const base: ContextoBoti = {
    rol: a.rol,
    clave: a.clave,
    minutos: min,
    tiendasAbiertas: 0,
    tieneUbicacion: a.tieneUbicacion,
    carritoCuantos: 0,
    pedidosNuevos: 0,
    productosTotal: 0,
    sinPrecio: 0,
    sinDescripcion: 0,
    chatsSinLeer: a.chatsSinLeer,
  };
  if (a.rol === 'cliente') {
    base.tiendasAbiertas = a.s.negocios.filter((n) => n.abierto).length;
    base.carritoCuantos = a.carrito ? a.carrito.lineas.length : 0;
    base.carritoNegocio = a.carrito?.negocio.nombre;
    const listo = a.s.pedidos.find((p) => p.clienteId === a.uid && p.estado === 'listo');
    if (listo) base.pedidoListo = { id: listo.id, negocio: a.s.negocios.find((n) => n.id === listo.negocioId)?.nombre ?? 'la tienda' };
  } else if (a.negocio) {
    base.miNegocioAbierto = a.negocio.abierto;
    base.miNegocioAuto = !!a.negocio.horarioAuto;
    base.pedidosNuevos = a.pedidosPendientes;
    const mios = a.s.productos.filter((p) => p.negocioId === a.negocio?.id);
    base.productosTotal = mios.length;
    base.sinPrecio = mios.filter((p) => p.precio == null).length;
    base.sinDescripcion = mios.filter((p) => !p.descripcion?.trim()).length;
  }
  return base;
}
