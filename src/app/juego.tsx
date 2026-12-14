import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, PanResponder, Platform, Pressable, useWindowDimensions, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useBoti } from '../lib/boti';
import {
  avanceDeRango,
  avanzar,
  BOTI_TAM,
  COSA_R,
  crearPartida,
  ESTADISTICA_VACIA,
  estaEnModoDulce,
  leerEstadistica,
  moverA,
  MUNDO_ANCHO,
  multiplicadorDe,
  POR_MULTIPLICADOR,
  rangoDe,
  registrarPartida,
  siguienteRango,
  VIDAS_MAX,
  type Cosa,
  type Efecto,
  type Estadistica,
  type Evento,
  type Partida,
  type ResultadoDePartida,
} from '../lib/juegoBoti';
import { paletasDe, paqueteDe, regalosNuevos, resumenDeRegalos, type Paleta, type Regalo } from '../lib/regalitos';
import { avisarRecord, useRegalitos } from '../lib/regalitosEstado';
import { notaDePaquete } from '../lib/sonidosBoti';
import { variarEmocion } from '../lib/variedad';
import { useStore } from '../store';
import { Boti, type DisparoEmocion, type EmocionBoti } from '../ui/Boti';
import { CosaDelJuego, ToldoDelJuego, VidaDelJuego } from '../ui/CosasDelJuego';
import { Btn } from '../ui/kit';
import { T } from '../ui/T';
import { C } from '../ui/theme';

/**
 * «Boti al vuelo»: el minijuego de Boti. Funciona sin internet (todo está dibujado aquí y la lógica vive en `src/lib/juegoBoti.ts`).
 * Se llega desde el aviso de «sin señal», desde el globo de Boti y desde Perfil → Boti. El récord se guarda en el teléfono.
 * Autor: José David Pérez Miguel
 */

const CLAVE_JUEGO = 'mercaboot:juego:v1';
const COLUMNA_MAX = 520;
/** El cielo cambia con lo que se va atrapando: día, durazno, atardecer, lila y noche (con los regalitos hay más cielos: ver lib/regalitos.ts). */
const PALETAS: readonly Paleta[] = paletasDe('dia');
const ESTRELLAS: readonly (readonly [number, number, number])[] = [
  [0.1, 0.14, 1.6], [0.26, 0.3, 1.1], [0.41, 0.12, 1.4], [0.55, 0.26, 1], [0.7, 0.1, 1.7], [0.86, 0.22, 1.2], [0.94, 0.4, 1.5],
  [0.06, 0.46, 1.2], [0.33, 0.52, 1.5], [0.62, 0.45, 1.1], [0.8, 0.58, 1.3], [0.18, 0.68, 1.4], [0.48, 0.7, 1.1], [0.9, 0.74, 1.6],
];

function mezclar(a: string, b: string, t: number): string {
  const n = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const c = (i: number) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * t).toString(16).padStart(2, '0');
  return `#${c(0)}${c(1)}${c(2)}`;
}

/** Los dos colores del cielo para un «tono» de 0 (día) a 4 (noche). */
function cielo(tono: number, paletas: readonly Paleta[]): [string, string] {
  const i = Math.min(paletas.length - 2, Math.max(0, Math.floor(tono)));
  const t = Math.min(1, Math.max(0, tono - i));
  return [mezclar(paletas[i][0], paletas[i + 1][0], t), mezclar(paletas[i][1], paletas[i + 1][1], t)];
}

/** Lo que se dibuja en cada cuadro (una copia: así la pantalla no toca el juego mientras corre). */
interface Vista {
  x: number;
  puntos: number;
  vidas: number;
  racha: number;
  multiplicador: number;
  nivel: number;
  dulce: boolean;
  dulceRestante: number;
  tono: number;
  cosas: { id: number; tipo: Cosa['tipo']; x: number; y: number; giro: number; perdida: boolean }[];
  efectos: Efecto[];
}

const VISTA_VACIA: Vista = { x: MUNDO_ANCHO / 2, puntos: 0, vidas: VIDAS_MAX, racha: 0, multiplicador: 1, nivel: 1, dulce: false, dulceRestante: 0, tono: 0, cosas: [], efectos: [] };

function tomarVista(p: Partida): Vista {
  return {
    x: p.x,
    puntos: p.puntos,
    vidas: p.vidas,
    racha: p.racha,
    multiplicador: multiplicadorDe(p.racha),
    nivel: p.nivel,
    dulce: estaEnModoDulce(p),
    dulceRestante: Math.max(0, p.dulceHasta - p.tiempo),
    tono: Math.round(Math.min(PALETAS.length - 1, p.atrapadas / 20) * 10) / 10,
    cosas: p.cosas.map((c) => ({ id: c.id, tipo: c.tipo, x: c.x, y: c.y, giro: c.giro, perdida: c.perdida })),
    efectos: p.efectos.map((e) => ({ ...e })),
  };
}

type Fase = 'inicio' | 'jugando' | 'pausa' | 'fin';

/** Lo que el juego necesita saber en medio de un toque o de un cuadro, sin volver a dibujar la pantalla. */
interface Motor {
  partida: Partida | null;
  fase: Fase;
  est: Estadistica;
  dims: { izq: number; escala: number; altoMundo: number };
  teclas: { izq: boolean; der: boolean };
  idEmocion: number;
  /** El instrumento de las notas que eligió la persona en sus regalitos (`null`: las de siempre). */
  paquete: string | null;
}

const ajustar = (motor: Motor, cambios: Partial<Motor>) => {
  Object.assign(motor, cambios);
};
const ponerTecla = (motor: Motor, lado: 'izq' | 'der', abajo: boolean) => {
  motor.teclas[lado] = abajo;
};

/** Con el dedo (o el mouse): Boti va hacia donde se toca o se arrastra. */
function crearDedo(motor: Motor) {
  const seguir = (pageX: number) => {
    const p = motor.partida;
    if (!p || motor.fase !== 'jugando') return;
    moverA(p, (pageX - motor.dims.izq) / motor.dims.escala);
  };
  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => seguir(e.nativeEvent.pageX),
    onPanResponderMove: (e, g) => seguir(g.moveX || e.nativeEvent.pageX),
  });
}

/* ───────── el fondo ───────── */

const Fondo = memo(function Fondo({ ancho, alto, tono, abajo, paletas }: { ancho: number; alto: number; tono: number; abajo: number; paletas: readonly Paleta[] }) {
  const [arriba, bajo] = cielo(tono, paletas);
  const estrellas = Math.min(1, Math.max(0, (tono - 2.6) / 1.4));
  return (
    <Svg width={ancho} height={alto} style={{ position: 'absolute', left: 0, top: 0 }}>
      <Defs>
        <LinearGradient id="cielo" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={arriba} />
          <Stop offset="1" stopColor={bajo} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={ancho} height={alto} fill="url(#cielo)" />
      {estrellas > 0
        ? ESTRELLAS.map(([fx, fy, r], i) => <Circle key={i} cx={fx * ancho} cy={fy * alto} r={r} fill="#FFFFFF" opacity={estrellas * (i % 2 ? 0.55 : 0.9)} />)
        : null}
      <Rect x={0} y={alto - abajo} width={ancho} height={abajo} fill="#FFFFFF" opacity={0.4} />
      <Rect x={0} y={alto - abajo} width={ancho} height={3} fill="#FFFFFF" opacity={0.55} />
    </Svg>
  );
});

/** Una nubecita que cruza despacio (solo adorno). */
const NubeAdorno = memo(function NubeAdorno({ ancho, y, tam, seg, desde }: { ancho: number; y: number; tam: number; seg: number; desde: number }) {
  const x = useState(() => new Animated.Value(desde))[0];
  useEffect(() => {
    const anim = Animated.loop(Animated.timing(x, { toValue: ancho + tam, duration: seg * 1000, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }));
    x.setValue(-tam);
    anim.start();
    return () => anim.stop();
  }, [x, ancho, tam, seg]);
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', top: y, left: 0, transform: [{ translateX: x }], opacity: 0.55 }}>
      <Svg width={tam} height={tam * 0.5} viewBox="0 0 100 50">
        <Circle cx={28} cy={32} r={16} fill="#FFFFFF" />
        <Circle cx={50} cy={24} r={21} fill="#FFFFFF" />
        <Circle cx={74} cy={32} r={15} fill="#FFFFFF" />
        <Rect x={28} y={32} width={46} height={15} fill="#FFFFFF" />
      </Svg>
    </Animated.View>
  );
});

const BotiDelJuego = memo(Boti);

/* ───────── pantalla ───────── */

export default function Juego() {
  const { estadoRed } = useStore();
  const { ajustes, cambiar, sonar } = useBoti();
  const { puesto } = useRegalitos();
  const paletas = paletasDe(puesto.cielo);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const colAncho = Math.min(width, COLUMNA_MAX);
  const izq = (width - colAncho) / 2;
  const escala = colAncho / MUNDO_ANCHO;
  const altoMundo = Math.max(80, (height - insets.bottom - 4) / escala);
  const abajo = insets.bottom + 26;
  const toldoAlto = insets.top + 30;

  const [fase, setFase] = useState<Fase>('inicio');
  const [vista, setVista] = useState<Vista>(VISTA_VACIA);
  const [est, setEst] = useState<Estadistica>(ESTADISTICA_VACIA);
  const [resultado, setResultado] = useState<ResultadoDePartida | null>(null);
  /** Los regalitos que se abrieron con esta partida (si subió de rango). */
  const [regalosAbiertos, setRegalosAbiertos] = useState<Regalo[]>([]);
  const [resumen, setResumen] = useState({ atrapadas: 0, mejorRacha: 0 });
  const [emocion, setEmocion] = useState<DisparoEmocion | null>(null);
  const ultimaEmocion = useRef<EmocionBoti | undefined>(undefined);

  // Lo que cambia sin necesidad de volver a dibujar (el juego en marcha, las teclas…). Solo se toca en eventos y efectos.
  const [motor] = useState<Motor>(() => ({ partida: null, fase: 'inicio', est: ESTADISTICA_VACIA, dims: { izq, escala, altoMundo }, teclas: { izq: false, der: false }, idEmocion: 0, paquete: null }));
  const destello = useState(() => new Animated.Value(0))[0];

  useEffect(() => {
    ajustar(motor, { dims: { izq, escala, altoMundo } });
  }, [motor, izq, escala, altoMundo]);
  useEffect(() => {
    ajustar(motor, { fase });
  }, [motor, fase]);
  const paqueteElegido = paqueteDe(puesto.sonido);
  useEffect(() => {
    ajustar(motor, { paquete: paqueteElegido });
  }, [motor, paqueteElegido]);

  // Lo guardado: el récord y las estadísticas.
  useEffect(() => {
    let vivo = true;
    AsyncStorage.getItem(CLAVE_JUEGO)
      .then((t) => {
        if (!vivo) return;
        const e = leerEstadistica(t);
        ajustar(motor, { est: e });
        setEst(e);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [motor]);

  const emocionar = useCallback(
    (pedida: EmocionBoti) => {
      ajustar(motor, { idEmocion: motor.idEmocion + 1 });
      // Una emoción parecida a la pedida y distinta a la última, para que no se vea siempre igual.
      const tipo = variarEmocion(pedida, ultimaEmocion.current);
      ultimaEmocion.current = tipo;
      // Sin sonido propio: los sonidos del juego los pone el juego.
      setEmocion({ tipo, id: motor.idEmocion, sonido: false });
    },
    [motor],
  );

  const golpeDeLuz = useCallback(() => {
    destello.setValue(0.4);
    Animated.timing(destello, { toValue: 0, duration: 380, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [destello]);

  const terminar = useCallback(
    (p: Partida) => {
      const antes = motor.est.record;
      const r = registrarPartida(motor.est, p);
      ajustar(motor, { est: r.estadistica });
      avisarRecord(r.estadistica.record);
      setEst(r.estadistica);
      setResultado(r);
      setRegalosAbiertos(r.rangoNuevo ? regalosNuevos(antes, r.estadistica.record) : []);
      setResumen({ atrapadas: p.atrapadas, mejorRacha: p.mejorRacha });
      AsyncStorage.setItem(CLAVE_JUEGO, JSON.stringify(r.estadistica)).catch(() => {});
      sonar(r.nuevoRecord ? 'record' : 'fin');
      emocionar(r.nuevoRecord ? 'celebra' : 'triste');
      // Un momentito para ver el último golpe antes de mostrar el resultado.
      setTimeout(() => setFase('fin'), 700);
    },
    [motor, sonar, emocionar],
  );

  /** Cada cosa que pasa en el juego hace sonar su notita y mover a Boti. */
  const manejar = useCallback(
    (eventos: Evento[], p: Partida) => {
      for (const e of eventos) {
        switch (e.tipo) {
          case 'atrapa':
            sonar(notaDePaquete(motor.paquete, e.racha - 1));
            if (e.subeMultiplicador) emocionar('brinco');
            break;
          case 'dorada':
            sonar('dorado');
            emocionar('estrellas');
            break;
          case 'vida':
            sonar('corazon');
            emocionar('enamorado');
            break;
          case 'golpe':
            sonar('golpe');
            golpeDeLuz();
            if (!p.terminada) emocionar('ups');
            break;
          case 'falla':
            if (e.rachaPerdida >= 3) sonar('gotita');
            break;
          case 'nivel':
            sonar('nivel');
            emocionar('celebra');
            break;
          case 'fin':
            terminar(p);
            break;
          default:
            break;
        }
      }
    },
    [sonar, emocionar, golpeDeLuz, terminar, motor],
  );

  const empezar = useCallback(() => {
    const nueva = crearPartida({ alto: motor.dims.altoMundo, semilla: (Math.random() * 0x7fffffff) | 0 });
    ajustar(motor, { partida: nueva });
    setVista(tomarVista(nueva));
    setResultado(null);
    setRegalosAbiertos([]);
    setFase('jugando');
    sonar('campanita');
  }, [motor, sonar]);

  const pausar = useCallback(() => {
    if (motor.fase === 'jugando') setFase('pausa');
  }, [motor]);

  // El motor: cada cuadro avanza el juego, hace sonar lo que pasó y vuelve a dibujar.
  useEffect(() => {
    if (fase !== 'jugando') return;
    let vivo = true;
    let id = 0;
    let ultimo = 0;
    const paso = (t: number) => {
      const p = motor.partida;
      if (!vivo || !p) return;
      const dt = ultimo ? (t - ultimo) / 1000 : 0;
      ultimo = t;
      const dir = (motor.teclas.der ? 1 : 0) - (motor.teclas.izq ? 1 : 0);
      if (dir) moverA(p, p.objetivo + dir * 120 * Math.min(dt, 0.05));
      const eventos = avanzar(p, dt);
      if (eventos.length) manejar(eventos, p);
      setVista(tomarVista(p));
      if (!p.terminada) id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => {
      vivo = false;
      cancelAnimationFrame(id);
    };
  }, [fase, manejar, motor]);

  // Si se sale de la pantalla o de la app, el juego se pausa solo.
  useFocusEffect(
    useCallback(() => {
      return () => pausar();
    }, [pausar]),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') pausar();
    });
    return () => sub.remove();
  }, [pausar]);

  // En computadora: flechas o A y D para mover, P o Escape para pausar, Enter para empezar.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const poner = (e: KeyboardEvent, abajoTecla: boolean) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') ponerTecla(motor, 'izq', abajoTecla);
      else if (k === 'arrowright' || k === 'd') ponerTecla(motor, 'der', abajoTecla);
      else return;
      e.preventDefault();
    };
    const abajoFn = (e: KeyboardEvent) => {
      poner(e, true);
      const k = e.key.toLowerCase();
      if ((k === 'p' || k === 'escape') && motor.fase === 'jugando') setFase('pausa');
      else if (k === 'enter' && (motor.fase === 'inicio' || motor.fase === 'fin')) empezar();
    };
    const arribaFn = (e: KeyboardEvent) => poner(e, false);
    window.addEventListener('keydown', abajoFn);
    window.addEventListener('keyup', arribaFn);
    return () => {
      window.removeEventListener('keydown', abajoFn);
      window.removeEventListener('keyup', arribaFn);
    };
  }, [empezar, motor]);

  // Con el dedo: Boti va hacia donde se toca o se arrastra.
  const dedo = useState(() => crearDedo(motor))[0];

  const salir = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);

  const rango = rangoDe(est.record);
  const posePuesta = vista.dulce && fase === 'jugando' ? 'fiesta' : rango.pose;
  const botiPx = BOTI_TAM * escala;
  const tamCosa = COSA_R * 2.5 * escala;

  return (
    <View style={{ flex: 1, backgroundColor: paletas[0][0] }}>
      <StatusBar style="dark" />
      <Fondo ancho={width} alto={height} tono={vista.tono} abajo={abajo} paletas={paletas} />
      <NubeAdorno ancho={width} y={height * 0.2} tam={120} seg={70} desde={-120} />
      <NubeAdorno ancho={width} y={height * 0.45} tam={90} seg={55} desde={width * 0.4} />
      <NubeAdorno ancho={width} y={height * 0.66} tam={110} seg={85} desde={width * 0.8} />

      {/* la zona de juego: se mueve a Boti con el dedo (o con el mouse) */}
      <View {...dedo.panHandlers} style={{ position: 'absolute', left: izq, top: 0, width: colAncho, height }}>
        {fase !== 'inicio' || vista.cosas.length > 0
          ? vista.cosas.map((c) => (
              <View
                key={c.id}
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: c.x * escala - tamCosa / 2,
                  top: c.y * escala - tamCosa / 2,
                  width: tamCosa,
                  height: tamCosa,
                  opacity: c.perdida ? 0.55 : 1,
                  transform: [{ rotate: `${c.giro}deg` }],
                }}
              >
                <CosaDelJuego tipo={c.tipo} tam={tamCosa} />
              </View>
            ))
          : null}

        {vista.efectos.map((e) => {
          const prog = Math.min(1, e.edad / e.dura);
          if (e.tipo === 'chispas') {
            return (
              <View key={e.id} pointerEvents="none" style={{ position: 'absolute', left: e.x * escala, top: e.y * escala }}>
                {[0, 1, 2, 3, 4, 5].map((i) => {
                  const ang = (i / 6) * Math.PI * 2;
                  const r = (4 + prog * 11) * escala;
                  return (
                    <View
                      key={i}
                      style={{
                        position: 'absolute',
                        left: Math.cos(ang) * r - 3,
                        top: Math.sin(ang) * r - 3,
                        width: 6,
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: i % 3 === 0 ? '#FFC93C' : i % 3 === 1 ? '#F4708B' : '#4FA655',
                        opacity: 1 - prog,
                      }}
                    />
                  );
                })}
              </View>
            );
          }
          if (e.tipo === 'texto') {
            return (
              <View key={e.id} pointerEvents="none" style={{ position: 'absolute', left: Math.max(6, Math.min(colAncho - 166, e.x * escala - 80)), top: e.y * escala - prog * 26, width: 160, alignItems: 'center', opacity: prog < 0.75 ? 1 : (1 - prog) * 4 }}>
                <View style={{ backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5 }}>
                  <T size={17} weight={800} color={C.greenDark}>
                    {e.texto}
                  </T>
                </View>
              </View>
            );
          }
          return (
            <View key={e.id} pointerEvents="none" style={{ position: 'absolute', left: e.x * escala - 30, top: e.y * escala - prog * 36, width: 60, alignItems: 'center', opacity: 1 - prog * prog }}>
              <T size={19} weight={800} color={C.greenDark} style={{ textShadowColor: '#FFFFFF', textShadowRadius: 4, textShadowOffset: { width: 0, height: 0 } }}>
                {e.texto}
              </T>
            </View>
          );
        })}

        <View pointerEvents="none" style={{ position: 'absolute', left: vista.x * escala - botiPx / 2, top: altoMundo * escala - botiPx + 4, width: botiPx, height: botiPx }}>
          <BotiDelJuego pose={posePuesta} size={botiPx} interactivo={false} emocion={emocion} />
        </View>
      </View>

      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: '#F4708B', opacity: destello }} />

      {/* el toldo del mercado y el marcador */}
      <View pointerEvents="none" style={{ position: 'absolute', left: izq, top: 0 }}>
        <ToldoDelJuego ancho={colAncho} alto={toldoAlto} />
      </View>
      <View style={{ position: 'absolute', left: izq, top: toldoAlto + 6, width: colAncho, paddingHorizontal: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Salir del juego" onPress={salir} style={botonRedondo}>
            <T size={22} weight={700} color={C.greenDark}>
              ‹
            </T>
          </Pressable>
          <View style={{ alignItems: 'center', gap: 4 }}>
            <View style={{ backgroundColor: 'rgba(255,255,255,0.88)', borderRadius: 18, paddingHorizontal: 18, paddingVertical: 4, minWidth: 96, alignItems: 'center' }}>
              <T size={26} weight={800} color={C.greenDark} accessibilityLiveRegion="polite" accessibilityLabel={`Puntos: ${vista.puntos}`}>
                {vista.puntos}
              </T>
            </View>
            <View style={{ flexDirection: 'row', gap: 3 }}>
              {Array.from({ length: VIDAS_MAX }, (_, i) => (
                <VidaDelJuego key={i} llena={i < vista.vidas} tam={22} />
              ))}
            </View>
          </View>
          {fase === 'jugando' ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Pausa" onPress={pausar} style={botonRedondo}>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                <View style={{ width: 5, height: 16, borderRadius: 2, backgroundColor: C.greenDark }} />
                <View style={{ width: 5, height: 16, borderRadius: 2, backgroundColor: C.greenDark }} />
              </View>
            </Pressable>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>
        {fase === 'jugando' ? (
          <View style={{ alignItems: 'center', marginTop: 6, gap: 5 }}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <View style={pastilla}>
                <T size={11.5} weight={700} color={C.greenDark}>
                  Nivel {vista.nivel}
                </T>
              </View>
              {vista.racha >= 2 ? (
                <View style={[pastilla, { backgroundColor: C.greenDark }]}>
                  <T size={11.5} weight={800} color={C.white}>
                    Racha {vista.racha} · x{vista.multiplicador}
                  </T>
                </View>
              ) : null}
              {vista.dulce ? (
                <View style={[pastilla, { backgroundColor: C.amber }]}>
                  <T size={11.5} weight={800} color={C.amberDeep}>
                    Modo dulce x2 · {Math.ceil(vista.dulceRestante)}
                  </T>
                </View>
              ) : null}
            </View>
            {vista.racha >= 1 && vista.multiplicador < 5 ? (
              <View style={{ width: 120, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.55)', overflow: 'hidden' }}>
                <View style={{ width: `${((vista.racha % POR_MULTIPLICADOR) / POR_MULTIPLICADOR) * 100}%`, height: 5, backgroundColor: C.green }} />
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      {fase === 'inicio' ? (
        <Cubierta>
          <BotiDelJuego pose={rango.pose} size={118} />
          <T size={28} weight={800} color={C.greenDark} style={{ textAlign: 'center' }}>
            Boti al vuelo
          </T>
          <T size={14} lh={1.4} color={C.muted} style={{ textAlign: 'center' }}>
            {estadoRed === 'sin-internet' ? 'Sin internet no hay problema: este juego funciona sin conexión.' : 'Un juego rápido que funciona incluso sin internet.'}
          </T>
          <View style={{ gap: 8, alignSelf: 'stretch' }}>
            <Regla tipos={['tomate', 'quesillo', 'pan']} texto="Atrapa lo rico con la bolsa de Boti. Cada una seguida suena más alto." />
            <Regla tipos={['nube']} texto="Esquiva las nubes enojadas: cada golpe te quita un corazón." />
            <Regla tipos={['estrella', 'corazon']} texto="La estrella da «modo dulce» (el doble de puntos); el corazón regala una vida." />
          </View>
          <T size={12} lh={1.4} color={C.muted} style={{ textAlign: 'center' }}>
            Si se te caen {4} cosas ricas seguidas, también pierdes un corazón.
          </T>
          <ResumenDeRango est={est} />
          <AccesoRegalitos record={est.record} />
          <Btn label="Jugar" onPress={empezar} h={52} style={{ alignSelf: 'stretch' }} />
          <InterruptorSonido activo={ajustes.activo && ajustes.sonidos} onPress={() => cambiar({ sonidos: !ajustes.sonidos })} />
          <T size={11.5} color={C.muted} style={{ textAlign: 'center' }}>
            Arrastra con el dedo. En computadora: flechas o A y D.
          </T>
        </Cubierta>
      ) : null}

      {fase === 'pausa' ? (
        <Cubierta>
          <T size={26} weight={800} color={C.greenDark}>
            Pausa
          </T>
          <T size={14} color={C.muted}>
            Boti te espera. Llevas {vista.puntos} puntos.
          </T>
          <Btn label="Seguir jugando" onPress={() => setFase('jugando')} h={52} style={{ alignSelf: 'stretch' }} />
          <InterruptorSonido activo={ajustes.activo && ajustes.sonidos} onPress={() => cambiar({ sonidos: !ajustes.sonidos })} />
          <Btn label="Salir" variant="outline" onPress={salir} h={48} style={{ alignSelf: 'stretch' }} />
        </Cubierta>
      ) : null}

      {fase === 'fin' && resultado ? (
        <Cubierta>
          <BotiDelJuego pose={resultado.nuevoRecord ? 'fiesta' : 'saludo'} size={104} emocion={emocion} />
          <T size={26} weight={800} color={C.greenDark} style={{ textAlign: 'center' }}>
            {resultado.nuevoRecord ? '¡Nuevo récord!' : '¡Buen juego!'}
          </T>
          <T size={44} weight={800} color={C.ink}>
            {vista.puntos}
          </T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Dato titulo="Récord" valor={String(resultado.estadistica.record)} />
            <Dato titulo="Atrapaste" valor={String(resumen.atrapadas)} />
            <Dato titulo="Mejor racha" valor={String(resumen.mejorRacha)} />
          </View>
          {resultado.rangoNuevo ? (
            <View style={{ backgroundColor: C.amberTint, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, gap: 4, alignSelf: 'stretch' }}>
              <T size={14} weight={800} color={C.amberDeep} style={{ textAlign: 'center' }}>
                ¡Nuevo rango: {resultado.rangoNuevo.nombre}!
              </T>
              {regalosAbiertos.length > 0 ? (
                <T size={12.5} lh={1.4} color={C.amberText} style={{ textAlign: 'center' }}>
                  Boti abrió {regalosAbiertos.length === 1 ? 'un regalito' : `${regalosAbiertos.length} regalitos`}: {regalosAbiertos.map((r) => r.nombre).join(', ')}.
                </T>
              ) : null}
            </View>
          ) : null}
          <ResumenDeRango est={resultado.estadistica} />
          {resultado.rangoNuevo ? (
            <Btn label="Ver mis regalitos" variant="outline" onPress={() => router.push('/regalitos')} h={46} style={{ alignSelf: 'stretch' }} />
          ) : (
            <AccesoRegalitos record={resultado.estadistica.record} />
          )}
          <Btn label="Otra vez" onPress={empezar} h={52} style={{ alignSelf: 'stretch' }} />
          <Btn label="Salir" variant="outline" onPress={salir} h={48} style={{ alignSelf: 'stretch' }} />
        </Cubierta>
      ) : null}
    </View>
  );
}

/* ───────── piezas de las tarjetas ───────── */

const botonRedondo = { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.88)', alignItems: 'center', justifyContent: 'center' } as const;
const pastilla = { backgroundColor: 'rgba(255,255,255,0.88)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 } as const;

function Cubierta({ children }: { children: React.ReactNode }) {
  const { height } = useWindowDimensions();
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(30,24,50,0.35)', alignItems: 'center', justifyContent: 'center', padding: 18 }}>
      <View
        style={{
          width: '100%',
          maxWidth: 380,
          maxHeight: height - 36,
          backgroundColor: C.white,
          borderRadius: 26,
          padding: 20,
          gap: 11,
          alignItems: 'center',
          shadowColor: '#000',
          shadowOpacity: 0.2,
          shadowRadius: 20,
          shadowOffset: { width: 0, height: 8 },
          elevation: 10,
        }}
      >
        {children}
      </View>
    </View>
  );
}

function Regla({ tipos, texto }: { tipos: Cosa['tipo'][]; texto: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flexDirection: 'row', width: 74, justifyContent: 'center' }}>
        {tipos.map((t, i) => (
          <View key={t} style={{ marginLeft: i ? -10 : 0 }}>
            <CosaDelJuego tipo={t} tam={tipos.length > 2 ? 30 : 36} />
          </View>
        ))}
      </View>
      <T size={13} lh={1.35} style={{ flex: 1 }}>
        {texto}
      </T>
    </View>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <View style={{ backgroundColor: C.greenTint, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12, alignItems: 'center', minWidth: 90 }}>
      <T size={18} weight={800} color={C.greenDark}>
        {valor}
      </T>
      <T size={11} color={C.muted}>
        {titulo}
      </T>
    </View>
  );
}

/** El rango de Boti según su récord, y cuánto falta para el siguiente. */
function ResumenDeRango({ est }: { est: Estadistica }) {
  const r = rangoDe(est.record);
  const sig = siguienteRango(est.record);
  return (
    <View style={{ alignSelf: 'stretch', gap: 5 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <T size={13} weight={800} color={C.greenDark}>
          {r.nombre}
        </T>
        <T size={12} color={C.muted}>
          Récord: {est.record}
        </T>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: C.grey, overflow: 'hidden' }}>
        <View style={{ width: `${avanceDeRango(est.record) * 100}%`, height: 8, backgroundColor: C.amber }} />
      </View>
      <T size={11.5} color={C.muted}>
        {sig ? `Con ${sig.desde} puntos Boti será «${sig.nombre}», estrena otro objeto y abre regalitos.` : '¡Tienes el rango más alto!'}
      </T>
    </View>
  );
}

/** Una fila para ir a los regalitos de Boti, con cuántos lleva abiertos. */
function AccesoRegalitos({ record }: { record: number }) {
  const { abiertos, total } = resumenDeRegalos(record);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Regalitos de Boti, ${abiertos} de ${total} abiertos`}
      onPress={() => router.push('/regalitos')}
      style={({ pressed }) => ({ alignSelf: 'stretch', minHeight: 44, borderRadius: 14, backgroundColor: C.greenTint, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, opacity: pressed ? 0.85 : 1 })}
    >
      <View style={{ flex: 1 }}>
        <T size={13.5} weight={800} color={C.greenDark}>
          Regalitos de Boti
        </T>
        <T size={11.5} color={C.muted}>
          {abiertos} de {total} abiertos · sombreros, cielos y sonidos
        </T>
      </View>
      <T size={18} weight={700} color={C.greenDark}>
        ›
      </T>
    </Pressable>
  );
}

function InterruptorSonido({ activo, onPress }: { activo: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: activo }} accessibilityLabel="Sonidos del juego" onPress={onPress} style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.grey, justifyContent: 'center' }}>
      <T size={13} weight={700} color={C.greyText}>
        Sonidos: {activo ? 'sí' : 'no'}
      </T>
    </Pressable>
  );
}
