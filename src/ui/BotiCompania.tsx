import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, useWindowDimensions, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { claveDePantalla, CONSEJOS, fraseDeEmocion, SIN_COMPANIA } from '../data/botiConsejos';
import { type AccionBoti, useBoti } from '../lib/boti';
import { crearMazo } from '../lib/variedad';
import { useStore } from '../store';
import { Boti, type EmocionBoti, type PoseBoti } from './Boti';
import { T } from './T';
import { C } from './theme';

const TAM = 96;
const MARGEN = 8;
/** Alto de la barra de pestañas: Boti se apoya justo encima. */
const BARRA = 64;
/** Sin tocar nada durante este tiempo, Boti se queda dormido. */
const SUENO_MS = 90_000;
/** Un rato antes de dormirse, bosteza. */
const BOSTEZO_ANTES_MS = 5_000;
/** Cada cuánto hace algo por su cuenta (una emoción o cambiar de objeto), y cuánto dura el objeto nuevo. */
const ENTRE_GRACIAS_MS = [14_000, 24_000] as const;
const OBJETO_MS = 8_000;
/** Las emociones alegres que elige al jugar solo. */
const JUEGOS: readonly EmocionBoti[] = ['brinco', 'baila', 'alegre', 'sorpresa', 'gira', 'enamorado', 'guino', 'estrellas', 'risa', 'lengua', 'beso', 'animo', 'fuerte', 'orgullo', 'duda', 'aburrido', 'timido', 'antojo'];
const CLAVE_INTRO = 'mercaboot:boti:intro:v1';

/**
 * El botón que Boti pone en sus consejos: a quien compra lo manda a preguntarle (ideas, dónde hay algo, «avísame cuando haya…»);
 * a quien vende, a su resumen del día. No sale en la pantalla a la que llevaría.
 */
function accionDeConsejo(rol: string | undefined, clave: string): AccionBoti | undefined {
  if (rol === 'cliente') return clave === 'ideas-ia' ? undefined : { texto: 'Pregúntame', ruta: '/ideas-ia' };
  if (rol === 'comerciante') return clave === 'comerciante' ? undefined : { texto: 'Mi resumen', ruta: '/comerciante' };
  return undefined;
}

/** Dónde está Boti respecto a su esquina y hasta dónde puede llegar. */
interface Arrastre {
  x: number;
  y: number;
  minX: number;
  minY: number;
}

function ajustarLimites(a: Arrastre, ancho: number, alto: number, arriba: number, abajo: number) {
  a.minX = -(ancho - TAM - MARGEN * 2);
  a.minY = -(alto - arriba - abajo - BARRA - TAM - MARGEN * 2);
}

/** Arrastrar a Boti con el dedo; al soltarlo, se queda donde lo dejaron (sin salirse de la pantalla). */
function crearArrastre(pan: Animated.ValueXY, a: Arrastre, alSoltar: () => void) {
  return PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 8,
    onPanResponderGrant: () => {
      pan.setOffset({ x: a.x, y: a.y });
      pan.setValue({ x: 0, y: 0 });
    },
    onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], { useNativeDriver: false }),
    onPanResponderRelease: (_e, g) => {
      pan.flattenOffset();
      a.x = Math.min(0, Math.max(a.minX, a.x + g.dx));
      a.y = Math.min(0, Math.max(a.minY, a.y + g.dy));
      Animated.spring(pan, { toValue: { x: a.x, y: a.y }, friction: 7, tension: 90, useNativeDriver: false }).start();
      alSoltar();
    },
  });
}

/**
 * Boti acompañando al usuario como mascota virtual: flota en una esquina, cambia de pose según la pantalla,
 * da consejos al tocarlo, se puede arrastrar a otro lugar y se duerme si nadie lo toca. Se puede ocultar
 * desde su globo o desde Perfil.
 */
export function BotiCompania() {
  const { ajustes, listo, mensaje, decir, callar, emocion, emocionar } = useBoti();
  const { cuenta, estadoRed } = useStore();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const segmentos: string[] = useSegments();
  const clave = claveDePantalla(segmentos);
  const oculta = SIN_COMPANIA.has(segmentos[0] ?? '');
  const visible = listo && ajustes.activo && ajustes.compania && !!cuenta && !oculta;

  // «sueno» guarda en qué pantalla se quedó dormido: al cambiar de pantalla despierta solo.
  const [sueno, setSueno] = useState<string | null>(null);
  const [actividad, setActividad] = useState(0);
  // «alterna» guarda en qué pantalla y con qué objeto está jugando; al cambiar de pantalla vuelve solo a su pose.
  const [alterna, setAlterna] = useState<{ clave: string; pose: PoseBoti } | null>(null);
  const [gracia, setGracia] = useState(0);
  const dormido = sueno === clave;
  const sinInternet = estadoRed === 'sin-internet';
  const turno = useRef<Record<string, number>>({});
  // Lo que hace por su cuenta sale de una baraja: no repite hasta haber hecho todo lo demás.
  const [mazoJuegos] = useState(() => crearMazo(JUEGOS));

  // Duerme tras un rato quieto; cualquier toque reinicia la cuenta.
  const despertar = useCallback(() => {
    setSueno(null);
    setActividad((n) => n + 1);
  }, []);
  useEffect(() => {
    if (!visible) return;
    const reloj = setTimeout(() => setSueno(clave), SUENO_MS);
    const bostezo = setTimeout(() => emocionar('bostezo'), SUENO_MS - BOSTEZO_ANTES_MS);
    return () => {
      clearTimeout(reloj);
      clearTimeout(bostezo);
    };
  }, [visible, clave, actividad, emocionar]);

  // La primera vez que se usa la app, Boti se presenta.
  useEffect(() => {
    if (!visible) return;
    let vivo = true;
    let espera: ReturnType<typeof setTimeout> | undefined;
    AsyncStorage.getItem(CLAVE_INTRO)
      .then((visto) => {
        if (!vivo || visto) return;
        espera = setTimeout(() => {
          decir('¡Hola! Soy Boti, tu compañero en Mercaboot. Tócame si quieres una pista, arrástrame si estorbo o quítame desde Perfil.', { pose: 'saludo', emocion: 'alegre', ms: 9000 });
          AsyncStorage.setItem(CLAVE_INTRO, '1').catch(() => {});
        }, 1400);
      })
      .catch(() => {});
    return () => {
      vivo = false;
      if (espera) clearTimeout(espera);
    };
  }, [visible, decir]);

  // Sin internet, se pone triste, se duerme y avisa una vez, con un botón para jugar mientras vuelve. Cuando vuelve la señal, lo celebra.
  const yaAvisoRed = useRef(false);
  useEffect(() => {
    if (!visible) return;
    if (sinInternet && !yaAvisoRed.current) {
      yaAvisoRed.current = true;
      decir('Me quedé sin señal. Sigues viendo lo último que se guardó. ¿Jugamos mientras vuelve?', {
        pose: 'dormido',
        emocion: 'triste',
        sonido: 'sinsenal',
        ms: 9000,
        accion: { texto: 'Jugar', ruta: '/juego' },
      });
    }
    if (!sinInternet && yaAvisoRed.current) {
      yaAvisoRed.current = false;
      if (estadoRed !== 'conectando') decir('¡Volvió la señal! Ya puedes publicar y chatear.', { pose: 'saludo', emocion: 'alegre', sonido: 'conectado', ms: 5000 });
    }
  }, [sinInternet, estadoRed, visible, decir]);

  // Cuando nadie lo toca, juega solo de vez en cuando: hace una emoción o cambia de objeto (gorro, lupa, megáfono…).
  const quieto = !visible || dormido || sinInternet;
  useEffect(() => {
    if (quieto) return;
    const espera = ENTRE_GRACIAS_MS[0] + Math.random() * (ENTRE_GRACIAS_MS[1] - ENTRE_GRACIAS_MS[0]);
    const reloj = setTimeout(() => {
      const otras = (CONSEJOS[clave] ?? CONSEJOS.general).alternas ?? CONSEJOS.general.alternas ?? [];
      if (otras.length > 0 && Math.random() < 0.5) setAlterna({ clave, pose: otras[Math.floor(Math.random() * otras.length)] });
      else emocionar(mazoJuegos.sacar());
      setGracia((n) => n + 1);
    }, espera);
    return () => clearTimeout(reloj);
  }, [quieto, clave, gracia, emocionar, mazoJuegos]);

  // El objeto nuevo se queda un rato y luego Boti vuelve a su pose de la pantalla.
  useEffect(() => {
    if (!alterna) return;
    const vuelta = setTimeout(() => setAlterna(null), OBJETO_MS);
    return () => clearTimeout(vuelta);
  }, [alterna]);

  // Si Boti hace una emoción por sí solo al ser tocado, el globo dice algo acorde.
  const alEmocionar = useCallback(
    (e: EmocionBoti) => {
      const frase = fraseDeEmocion(e);
      if (frase) decir(frase, { ms: 4500 });
    },
    [decir],
  );

  /* ───── arrastrar ───── */
  const pan = useState(() => new Animated.ValueXY({ x: 0, y: 0 }))[0];
  const [arrastre] = useState<Arrastre>(() => ({ x: 0, y: 0, minX: 0, minY: 0 }));
  useEffect(() => {
    ajustarLimites(arrastre, width, height, insets.top, insets.bottom);
  }, [arrastre, width, height, insets.top, insets.bottom]);
  const [movimiento] = useState(() => crearArrastre(pan, arrastre, despertar));

  const pantalla = CONSEJOS[clave] ?? CONSEJOS.general;
  const darConsejo = useCallback(() => {
    if (dormido) emocionar('bostezo');
    despertar();
    setAlterna(null);
    const lista = [...pantalla.consejos, ...CONSEJOS.general.consejos.slice(2)];
    const n = turno.current[clave] ?? 0;
    turno.current[clave] = n + 1;
    // El toque ya suena dentro de Boti; aquí solo cambia el globo.
    decir(lista[n % lista.length], { pose: pantalla.pose, ms: 6500, accion: accionDeConsejo(cuenta?.rol, clave) });
  }, [clave, pantalla, decir, despertar, dormido, emocionar, cuenta?.rol]);

  const irA = useCallback(
    (ruta: string) => {
      callar();
      try {
        router.push(ruta as never);
      } catch {
        // la pantalla todavía no estaba lista: no pasa nada
      }
    },
    [callar],
  );

  if (!visible) return null;

  const jugando = alterna && alterna.clave === clave ? alterna.pose : null;
  const base: PoseBoti = sinInternet || dormido ? 'dormido' : (jugando ?? pantalla.pose);
  const pose = mensaje?.pose ?? base;
  // El globo va a la izquierda de Boti (está pegado al borde derecho).
  const globoAncho = Math.min(230, width - TAM - MARGEN * 3);

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      <Animated.View
        {...movimiento.panHandlers}
        style={{
          position: 'absolute',
          right: MARGEN,
          bottom: insets.bottom + BARRA + MARGEN,
          width: TAM,
          height: TAM,
          transform: pan.getTranslateTransform(),
        }}
      >
        {mensaje ? (
          <View
            accessibilityRole="alert"
            style={{
              position: 'absolute',
              right: TAM - 4,
              bottom: TAM * 0.55,
              width: globoAncho,
              backgroundColor: C.ink,
              borderRadius: 16,
              borderBottomRightRadius: 4,
              paddingTop: 10,
              paddingHorizontal: 14,
              paddingBottom: 8,
              gap: 6,
            }}
          >
            <T size={13} lh={1.4} color={C.white}>
              {mensaje.texto}
            </T>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 16 }}>
              {mensaje.accion ? (
                <Pressable accessibilityRole="button" accessibilityLabel={mensaje.accion.texto} hitSlop={8} onPress={() => irA(mensaje.accion?.ruta ?? '/')}>
                  <T size={12} weight={800} color={C.amber}>
                    {mensaje.accion.texto}
                  </T>
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" accessibilityLabel="Cerrar el mensaje" hitSlop={8} onPress={callar}>
                <T size={12} weight={700} color={C.white}>
                  Entendido
                </T>
              </Pressable>
            </View>
          </View>
        ) : null}
        <Boti pose={pose} size={TAM} onPress={darConsejo} emocion={emocion} alEmocionar={alEmocionar} />
      </Animated.View>
    </View>
  );
}
