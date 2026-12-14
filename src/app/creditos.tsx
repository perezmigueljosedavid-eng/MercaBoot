import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  ImageSourcePropType,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  ScrollViewInstance,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';
import { router } from 'expo-router';
import {
  ANCHO_MARCO,
  DERECHOS,
  ESCUELA,
  HECHA_CON,
  PEGATINAS,
  PERSONAS,
  type MovimientoPegatina,
  type PegatinaPuesta,
  type Persona,
} from '../lib/creditos';
import { Boti, type DisparoEmocion } from '../ui/Boti';
import { BackBtn, Btn, Card, Screen } from '../ui/kit';
import { T } from '../ui/T';
import { C } from '../ui/theme';

/**
 * «Créditos»: quiénes hicieron Mercaboot, como los créditos del final de una película animada. Aparece una claqueta que da el golpe, cada
 * persona entra con su foto en un marco en forma de mancha y con pegatinas encima (moñito, estrellas y botones), Boti sale como
 * personaje y al final viene el «FIN». Todo se mueve, y lo que está abajo se anima cuando llegas a verlo.
 * Se queda quieto si el teléfono tiene activado «reducir movimiento». Los colores son los de la app.
 * Se puede abrir sin iniciar sesión. Los datos y las fotos están en lib/creditos.ts y assets/creditos/.
 * Autor: José David Pérez Miguel
 */

const nativo = Platform.OS !== 'web';

const IMAGENES: Record<string, ImageSourcePropType> = {
  'liston-cuadros.png': require('../../assets/creditos/liston-cuadros.png'),
  'estrella-plata.png': require('../../assets/creditos/estrella-plata.png'),
  'boton-estrella.png': require('../../assets/creditos/boton-estrella.png'),
  'boton-azul.png': require('../../assets/creditos/boton-azul.png'),
  'marco-david.webp': require('../../assets/creditos/marco-david.webp'),
  'marco-ella.webp': require('../../assets/creditos/marco-ella.webp'),
};

/* ───────── ayudas de animación ───────── */

const timing = (v: Animated.Value, a: number, ms: number, easing: (t: number) => number = Easing.inOut(Easing.sin)) =>
  Animated.timing(v, { toValue: a, duration: ms, easing, useNativeDriver: nativo });

/** ¿La persona pidió «reducir movimiento» en su teléfono? Entonces todo queda quieto y ya puesto. */
function useSinMovimiento() {
  const [sin, setSin] = useState(false);
  useEffect(() => {
    let vivo = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((r) => vivo && setSin(!!r))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => setSin(!!v));
    return () => {
      vivo = false;
      sub.remove();
    };
  }, []);
  return sin;
}

/** De 0 a 1 una sola vez, cuando `activo` se vuelve cierto. */
function useEntrada(activo: boolean, sinMov: boolean, retraso: number, tipo: 'resorte' | 'suave' = 'suave') {
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (!activo) return;
    if (sinMov) {
      v.setValue(1);
      return;
    }
    const a = Animated.sequence([
      Animated.delay(retraso),
      tipo === 'resorte'
        ? Animated.spring(v, { toValue: 1, friction: 5, tension: 90, useNativeDriver: nativo })
        : timing(v, 1, 700, Easing.out(Easing.cubic)),
    ]);
    a.start();
    return () => a.stop();
  }, [activo, sinMov, retraso, tipo, v]);
  return v;
}

/** Va y viene entre 0 y 1 sin parar (mientras esté activo y no se pida reducir movimiento). */
function useVaiven(activo: boolean, sinMov: boolean, ms: number, espera: number) {
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (!activo || sinMov) return;
    const bucle = Animated.loop(Animated.sequence([timing(v, 1, ms), timing(v, 0, ms)]));
    const t = setTimeout(() => bucle.start(), espera);
    return () => {
      clearTimeout(t);
      bucle.stop();
    };
  }, [activo, sinMov, ms, espera, v]);
  return v;
}

/* ───────── pegatinas ───────── */

const DURACION: Record<MovimientoPegatina, number> = { brilla: 1100, cuelga: 1300, rebota: 900, gira: 1600 };

function transformacionQuieta(mov: MovimientoPegatina, v: Animated.Value) {
  const sube = (a: number, b: number) => v.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
  const grados = (a: number, b: number) => v.interpolate({ inputRange: [0, 1], outputRange: [`${a}deg`, `${b}deg`] });
  switch (mov) {
    case 'brilla':
      return [{ rotate: grados(-6, 6) }, { scale: sube(1, 1.13) }];
    case 'cuelga':
      return [{ rotate: grados(-7, 7) }, { translateY: sube(0, 2) }];
    case 'rebota':
      return [{ translateY: sube(0, -7) }, { rotate: grados(-4, 4) }];
    case 'gira':
      return [{ rotate: grados(-10, 10) }, { scale: sube(1, 1.06) }];
  }
}

function Pegatina({
  p,
  factor,
  activo,
  sinMov,
  retraso,
}: {
  p: PegatinaPuesta;
  factor: number;
  activo: boolean;
  sinMov: boolean;
  retraso: number;
}) {
  const d = PEGATINAS[p.clave];
  const ancho = p.ancho * factor;
  const alto = (ancho * d.alto) / d.ancho;
  const entrada = useEntrada(activo, sinMov, retraso, 'resorte');
  const quieta = useVaiven(activo, sinMov, DURACION[d.movimiento], retraso + 800);
  const toque = useState(() => new Animated.Value(0))[0];
  const gira = d.movimiento === 'gira' || d.movimiento === 'brilla';

  const tocar = () => {
    if (sinMov) return;
    toque.setValue(0);
    Animated.timing(toque, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: nativo }).start();
  };

  return (
    <Animated.View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: p.izq !== undefined ? p.izq * factor : undefined,
        right: p.der !== undefined ? p.der * factor : undefined,
        top: p.arr !== undefined ? p.arr * factor : undefined,
        bottom: p.aba !== undefined ? p.aba * factor : undefined,
        width: ancho,
        height: alto,
        opacity: entrada.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: [{ scale: entrada }, { rotate: entrada.interpolate({ inputRange: [0, 1], outputRange: [`${p.giro - 50}deg`, `${p.giro}deg`] }) }],
      }}
    >
      <Pressable accessible={false} onPress={tocar} style={{ flex: 1 }}>
        <Animated.View style={{ flex: 1, transform: transformacionQuieta(d.movimiento, quieta) }}>
          <Animated.View
            style={{
              flex: 1,
              transform: [
                { scale: toque.interpolate({ inputRange: [0, 0.35, 1], outputRange: [1, 1.3, 1] }) },
                {
                  rotate: gira
                    ? toque.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] })
                    : toque.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: ['0deg', '-14deg', '14deg', '-8deg', '0deg'] }),
                },
              ],
            }}
          >
            <Image source={IMAGENES[d.archivo]} style={{ width: '100%', height: '100%', resizeMode: 'contain' }} accessible={false} />
          </Animated.View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

/* ───────── claqueta y chispas ───────── */

const PUNTA = 'M12 1.5l3 7.2 7.8.6-5.9 5.1 1.8 7.6L12 17.9 5.3 22l1.8-7.6L1.2 9.3l7.8-.6z';

function Chispa({ x, y, tam, color, retraso, activo, sinMov }: { x: number; y: number; tam: number; color: string; retraso: number; activo: boolean; sinMov: boolean }) {
  const v = useVaiven(activo, sinMov, 900, retraso);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: tam,
        height: tam,
        opacity: sinMov ? 1 : v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
        transform: [{ scale: sinMov ? 1 : v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1.15] }) }, { rotate: sinMov ? '0deg' : v.interpolate({ inputRange: [0, 1], outputRange: ['-20deg', '20deg'] }) }],
      }}
    >
      <Svg width={tam} height={tam} viewBox="0 0 24 24">
        <Path d={PUNTA} fill={color} />
      </Svg>
    </Animated.View>
  );
}

function Rayas({ ancho, alto }: { ancho: number; alto: number }) {
  const n = Math.ceil(ancho / 14) + 3;
  return (
    <View style={{ width: ancho, height: alto, borderRadius: 5, overflow: 'hidden', borderWidth: 2, borderColor: C.ink, backgroundColor: C.white }}>
      <Svg width={ancho} height={alto}>
        {Array.from({ length: n }, (_, i) => (
          <Polygon key={i} points={`${i * 14 - 10},${alto} ${i * 14 + 4},${alto} ${i * 14 + 18},0 ${i * 14 + 4},0`} fill={i % 2 ? C.white : C.green} />
        ))}
      </Svg>
    </View>
  );
}

/** La claqueta: la tapa se abre y da el golpe (con su rebote) al empezar. */
function Claqueta({ activo, sinMov }: { activo: boolean; sinMov: boolean }) {
  const W = 184;
  const golpe = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (!activo) return;
    if (sinMov) {
      golpe.setValue(1);
      return;
    }
    const a = Animated.sequence([Animated.delay(500), timing(golpe, 1, 620, Easing.bounce)]);
    a.start();
    return () => a.stop();
  }, [activo, sinMov, golpe]);

  return (
    <View accessible accessibilityLabel="Claqueta de Mercaboot" style={{ width: W, height: 118, marginTop: 40 }}>
      <Animated.View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: W,
          height: 26,
          transform: [{ translateX: -W / 2 }, { rotate: golpe.interpolate({ inputRange: [0, 1], outputRange: ['-26deg', '0deg'] }) }, { translateX: W / 2 }],
        }}
      >
        <Rayas ancho={W} alto={26} />
      </Animated.View>
      <View style={{ position: 'absolute', top: 29, left: 0 }}>
        <Rayas ancho={W} alto={26} />
      </View>
      <View
        style={{
          position: 'absolute',
          top: 55,
          left: 0,
          width: W,
          height: 62,
          backgroundColor: C.ink,
          borderBottomLeftRadius: 12,
          borderBottomRightRadius: 12,
          paddingHorizontal: 14,
          justifyContent: 'center',
          gap: 1,
        }}
      >
        <T size={10} weight={800} color={C.greenTint} ls={0.14}>
          PRODUCCIÓN
        </T>
        <T size={18} weight={800} color={C.white} ls={-0.01}>
          Mercaboot
        </T>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T size={10} weight={700} color={C.off}>
            ESCENA 1 · TOMA 1
          </T>
          <T size={10} weight={700} color={C.off}>
            2026
          </T>
        </View>
      </View>
      <Chispa x={-30} y={36} tam={16} color={C.amber} retraso={0} activo={activo} sinMov={sinMov} />
      <Chispa x={W + 12} y={18} tam={20} color={C.green} retraso={300} activo={activo} sinMov={sinMov} />
      <Chispa x={W + 2} y={96} tam={13} color={C.amber} retraso={600} activo={activo} sinMov={sinMov} />
      <Chispa x={-20} y={100} tam={12} color={C.green} retraso={900} activo={activo} sinMov={sinMov} />
    </View>
  );
}

/* ───────── escenas ───────── */

/** Un bloque de la pantalla que se «activa» (empieza a animarse) cuando el scroll llega hasta él. */
function Escena({ alcance, children }: { alcance: number; children: (activo: boolean) => React.ReactNode }) {
  const [y, setY] = useState<number | null>(null);
  const activo = y !== null && y < alcance - 80;
  return <View onLayout={(e) => setY(e.nativeEvent.layout.y)}>{children(activo)}</View>;
}

/** Una mancha suave de color detrás de la foto (como la forma que se ve en Canva, pero en los colores de la app). Respira despacio. */
function Halo({ ancho, alto, color, giro, activo, sinMov }: { ancho: number; alto: number; color: string; giro: number; activo: boolean; sinMov: boolean }) {
  const respira = useVaiven(activo, sinMov, 2600, 600);
  const entra = useEntrada(activo, sinMov, 150);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: ancho * 0.08,
        top: alto * 0.1,
        width: ancho * 0.92,
        height: alto * 0.9,
        backgroundColor: color,
        borderTopLeftRadius: ancho * 0.5,
        borderTopRightRadius: ancho * 0.38,
        borderBottomRightRadius: ancho * 0.52,
        borderBottomLeftRadius: ancho * 0.42,
        opacity: entra,
        transform: [{ rotate: `${giro}deg` }, { scale: respira.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }],
      }}
    />
  );
}

function TarjetaPersona({ persona, ancho, activo, sinMov, indice }: { persona: Persona; ancho: number; activo: boolean; sinMov: boolean; indice: number }) {
  const factor = ancho / ANCHO_MARCO;
  const alto = Math.round((ancho * persona.fotoAlto) / persona.fotoAncho);
  const dir = indice % 2 ? 1 : -1;
  const entrada = useEntrada(activo, sinMov, 0);
  const nombre = useEntrada(activo, sinMov, 650);
  const flota = useVaiven(activo, sinMov, 2300, 1000 + indice * 450);

  return (
    <View style={{ marginBottom: 34 }}>
      <Card r={28} style={{ paddingTop: 30, paddingBottom: 26, alignItems: 'center', gap: 20, borderWidth: 0, shadowColor: C.greenDark, shadowOpacity: 0.1, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 3 }}>
        <Animated.View
          style={{
            width: ancho,
            height: alto,
            opacity: entrada,
            transform: [
              { translateY: entrada.interpolate({ inputRange: [0, 1], outputRange: [50, 0] }) },
              { rotate: entrada.interpolate({ inputRange: [0, 1], outputRange: [`${dir * 6}deg`, '0deg'] }) },
            ],
          }}
        >
          <Halo ancho={ancho} alto={alto} color={indice % 2 ? C.greenTint : C.amberTint} giro={dir * -7} activo={activo} sinMov={sinMov} />
          <Animated.View
            style={{
              flex: 1,
              transform: [
                { translateY: flota.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) },
                { rotate: flota.interpolate({ inputRange: [0, 1], outputRange: [`${-dir * 0.8}deg`, `${dir * 0.8}deg`] }) },
              ],
            }}
          >
            <Image source={IMAGENES[persona.foto]} accessibilityLabel={persona.descripcionFoto} style={{ width: '100%', height: '100%', resizeMode: 'contain' }} />
          </Animated.View>
          {persona.pegatinas.map((p, i) => (
            <Pegatina key={`${p.clave}-${i}`} p={p} factor={factor} activo={activo} sinMov={sinMov} retraso={520 + i * 190} />
          ))}
        </Animated.View>
        <Animated.View
          style={{
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 16,
            opacity: nombre,
            transform: [{ translateY: nombre.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
          }}
        >
          <T size={21} weight={800} ls={-0.02} style={{ textAlign: 'center' }}>
            {persona.nombre}
          </T>
          <T size={13} weight={700} color={C.green}>
            {persona.rol}
          </T>
        </Animated.View>
      </Card>
    </View>
  );
}

function EscenaBoti({ activo, sinMov }: { activo: boolean; sinMov: boolean }) {
  const entrada = useEntrada(activo, sinMov, 0);
  const globo = useEntrada(activo, sinMov, 900, 'resorte');
  const [disparo, setDisparo] = useState<DisparoEmocion | null>(null);
  useEffect(() => {
    if (!activo) return;
    const t = setTimeout(() => setDisparo({ tipo: 'celebra', id: 1 }), 600);
    return () => clearTimeout(t);
  }, [activo]);

  return (
    <Animated.View
      style={{
        opacity: entrada,
        transform: [{ scale: entrada.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }],
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        marginBottom: 30,
      }}
    >
      <Boti pose="aplauso" size={120} emocion={disparo} />
      <Animated.View
        style={{
          backgroundColor: C.white,
          borderWidth: 1.5,
          borderColor: C.green,
          borderRadius: 18,
          paddingHorizontal: 14,
          paddingVertical: 10,
          maxWidth: 170,
          opacity: globo.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }),
          transform: [{ scale: globo }],
        }}
      >
        <T size={14} weight={800} color={C.green} lh={1.25}>
          ¡Gracias por usar Mercaboot!
        </T>
      </Animated.View>
    </Animated.View>
  );
}

/** Confeti de estrellitas que sale del sello una sola vez. */
const CONFETI = [
  { a: -150, d: 74, c: C.amber, t: 14 },
  { a: -118, d: 92, c: C.green, t: 12 },
  { a: -84, d: 100, c: C.amber, t: 16 },
  { a: -52, d: 90, c: C.green, t: 12 },
  { a: -22, d: 76, c: C.amber, t: 14 },
  { a: 160, d: 62, c: C.green, t: 10 },
  { a: 20, d: 66, c: C.amber, t: 10 },
];
function Confeti({ activo, sinMov }: { activo: boolean; sinMov: boolean }) {
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (!activo || sinMov) return;
    const a = Animated.sequence([Animated.delay(450), timing(v, 1, 1300, Easing.out(Easing.cubic))]);
    a.start();
    return () => a.stop();
  }, [activo, sinMov, v]);
  if (sinMov) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: 22, width: 0, height: 0 }}>
      {CONFETI.map((c, i) => {
        const rad = (c.a * Math.PI) / 180;
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left: -c.t / 2,
              top: -c.t / 2,
              width: c.t,
              height: c.t,
              opacity: v.interpolate({ inputRange: [0, 0.1, 0.7, 1], outputRange: [0, 1, 1, 0] }),
              transform: [
                { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(rad) * c.d] }) },
                { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(rad) * c.d + 14] }) },
                { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${(i % 2 ? 1 : -1) * 200}deg`] }) },
                { scale: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.3, 1.1, 0.7] }) },
              ],
            }}
          >
            <Svg width={c.t} height={c.t} viewBox="0 0 24 24">
              <Path d={PUNTA} fill={c.c} />
            </Svg>
          </Animated.View>
        );
      })}
    </View>
  );
}

function EscenaFin({ activo, sinMov, alVolver }: { activo: boolean; sinMov: boolean; alVolver: () => void }) {
  const sello = useEntrada(activo, sinMov, 0, 'resorte');
  const resto = useEntrada(activo, sinMov, 600);
  return (
    <View style={{ alignItems: 'center', gap: 18, paddingTop: 6 }}>
      <View style={{ alignItems: 'center', minHeight: 54 }}>
        <Confeti activo={activo} sinMov={sinMov} />
        <Animated.View style={{ opacity: sello.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ scale: sello }, { rotate: '-4deg' }] }}>
          <View style={{ backgroundColor: C.green, paddingHorizontal: 30, paddingVertical: 10, borderRadius: 999 }}>
            <T size={22} weight={800} color={C.white} ls={0.2}>
              FIN
            </T>
          </View>
        </Animated.View>
      </View>
      <Animated.View style={{ alignItems: 'center', gap: 14, alignSelf: 'stretch', opacity: resto, transform: [{ translateY: resto.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
        <Btn label="Ver otra vez" variant="outline" h={46} r={14} size={15} onPress={alVolver} style={{ alignSelf: 'stretch' }} />
        <Pressable accessibilityRole="link" onPress={() => router.push('/acerca-de')} hitSlop={8}>
          <T size={12} lh={1.5} color={C.muted} style={{ textAlign: 'center' }}>
            {HECHA_CON} <T size={12} weight={700} color={C.green}>Licencias ›</T>
          </T>
        </Pressable>
        <T size={11} lh={1.5} color={C.muted} style={{ textAlign: 'center' }}>
          {DERECHOS}
        </T>
      </Animated.View>
    </View>
  );
}

/* ───────── la pantalla ───────── */

export default function Creditos() {
  const sinMov = useSinMovimiento();
  const { width, height } = useWindowDimensions();
  const [vuelta, setVuelta] = useState(0);
  const [alcance, setAlcance] = useState(height);
  const maximo = useRef(height);
  const lista = useRef<ScrollViewInstance>(null);

  const columna = Math.min(width, 520);
  const anchoMarco = Math.max(150, Math.min(ANCHO_MARCO, columna - 40 - 100));

  const alDesplazar = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const llega = e.nativeEvent.contentOffset.y + e.nativeEvent.layoutMeasurement.height;
    if (llega > maximo.current + 30) {
      maximo.current = llega;
      setAlcance(llega);
    }
  };

  const verOtraVez = () => {
    maximo.current = height;
    setAlcance(height);
    lista.current?.scrollTo({ y: 0, animated: !sinMov });
    setVuelta((v) => v + 1);
  };

  return (
    <Screen scroll={false} bottomInset>
      <ScrollView
        ref={lista}
        style={{ flex: 1 }}
        contentContainerStyle={{ alignItems: 'center', paddingBottom: 40 }}
        onScroll={alDesplazar}
        scrollEventThrottle={32}
        showsVerticalScrollIndicator={false}
      >
        <View key={vuelta} style={{ width: '100%', maxWidth: 520, paddingHorizontal: 20 }}>
          <View style={{ paddingTop: 8, marginLeft: -8 }}>
            <BackBtn />
          </View>

          <Escena alcance={alcance}>{(activo) => <Cabecera activo={activo} sinMov={sinMov} />}</Escena>

          {PERSONAS.map((p, i) => (
            <Escena key={p.id} alcance={alcance}>
              {(activo) => <TarjetaPersona persona={p} ancho={anchoMarco} activo={activo} sinMov={sinMov} indice={i} />}
            </Escena>
          ))}

          <Escena alcance={alcance}>{(activo) => <EscenaBoti activo={activo} sinMov={sinMov} />}</Escena>

          <Escena alcance={alcance}>{(activo) => <EscenaFin activo={activo} sinMov={sinMov} alVolver={verOtraVez} />}</Escena>
        </View>
      </ScrollView>
    </Screen>
  );
}

function Cabecera({ activo, sinMov }: { activo: boolean; sinMov: boolean }) {
  const titulo = useEntrada(activo, sinMov, 1050, 'resorte');
  const escuela = useEntrada(activo, sinMov, 1350);
  return (
    <View style={{ alignItems: 'center', paddingBottom: 30 }}>
      <Claqueta activo={activo} sinMov={sinMov} />
      <Animated.View style={{ marginTop: 22, opacity: titulo.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ scale: titulo }] }}>
        <T size={38} weight={800} ls={-0.02} accessibilityRole="header">
          Créditos
        </T>
      </Animated.View>
      <Animated.View style={{ alignItems: 'center', gap: 2, marginTop: 8, paddingHorizontal: 12, opacity: escuela, transform: [{ translateY: escuela.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
        <T size={14} weight={700} color={C.green} style={{ textAlign: 'center' }}>
          {ESCUELA.carrera}
        </T>
        <T size={12.5} lh={1.4} color={C.muted} style={{ textAlign: 'center' }}>
          {ESCUELA.facultad}
        </T>
        <T size={12.5} lh={1.4} color={C.muted} style={{ textAlign: 'center' }}>
          {ESCUELA.universidad}
        </T>
      </Animated.View>
    </View>
  );
}
