import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useBoti } from '../lib/boti';
import { avanceDeRango, RANGOS, rangoDe, siguienteRango } from '../lib/juegoBoti';
import {
  abiertosCon,
  estaAbierto,
  faltanPuntos,
  paletasDe,
  paqueteDe,
  regalosDe,
  regalosNuevos,
  resumenDeRegalos,
  TIPOS,
  type Regalo,
  type TipoRegalo,
} from '../lib/regalitos';
import { elegirRegalo, useRegalitos } from '../lib/regalitosEstado';
import { notaDePaquete } from '../lib/sonidosBoti';
import { useSinMovimiento } from '../lib/usarSinMovimiento';
import { Boti, type DisparoEmocion } from '../ui/Boti';
import { Icon } from '../ui/Icon';
import { BackBtn, Btn, Card, Screen } from '../ui/kit';
import { T } from '../ui/T';
import { C } from '../ui/theme';

/**
 * «Regalitos de Boti»: lo que se abre al subir de rango en «Boti al vuelo». Arriba está Boti con lo que trae puesto, en el cielo
 * que eligió; abajo, los regalitos por clase (accesorios, cielos y sonidos): los abiertos se tocan para ponerlos y los que faltan
 * dicen con qué rango se abren. Funciona sin internet y sin cuenta; todo se guarda en el teléfono.
 * Autor: José David Pérez Miguel
 */

const nativo = Platform.OS !== 'web';
const COLUMNA_MAX = 520;
const CLAVE_VISTOS = 'mercaboot:regalitos:vistos:v1';
const clave = (r: Regalo) => `${r.tipo}:${r.id}`;

/* ───────── pedacitos animados ───────── */

/** Entra desde abajo con un fundido, uno tras otro (se queda quieto si la persona pidió reducir movimiento). */
function Aparece({ i, children, sinMov }: { i: number; children: React.ReactNode; sinMov: boolean }) {
  const v = useState(() => new Animated.Value(sinMov ? 1 : 0))[0];
  useEffect(() => {
    if (sinMov) return;
    const a = Animated.timing(v, { toValue: 1, duration: 420, delay: 80 + Math.min(i, 12) * 55, easing: Easing.out(Easing.cubic), useNativeDriver: nativo });
    a.start();
    return () => a.stop();
  }, [v, i, sinMov]);
  return <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>{children}</Animated.View>;
}

/** Una nubecita que cruza despacio el cielo. */
const Nube = memo(function Nube({ ancho, y, tam, seg, desde, sinMov }: { ancho: number; y: number; tam: number; seg: number; desde: number; sinMov: boolean }) {
  const x = useState(() => new Animated.Value(desde * ancho))[0];
  useEffect(() => {
    if (sinMov) return;
    x.setValue(desde * ancho);
    const resto = (ancho + tam - desde * ancho) / (ancho + tam);
    const fase = Animated.timing(x, { toValue: ancho + tam, duration: seg * 1000 * resto, easing: Easing.linear, useNativeDriver: nativo });
    const siempre = Animated.loop(Animated.sequence([Animated.timing(x, { toValue: -tam, duration: 0, useNativeDriver: nativo }), Animated.timing(x, { toValue: ancho + tam, duration: seg * 1000, easing: Easing.linear, useNativeDriver: nativo })]));
    Animated.sequence([fase, Animated.timing(x, { toValue: -tam, duration: 0, useNativeDriver: nativo })]).start(({ finished }) => {
      if (finished) siempre.start();
    });
    return () => {
      x.stopAnimation();
      siempre.stop();
    };
  }, [x, ancho, tam, seg, desde, sinMov]);
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', top: y, left: 0, transform: [{ translateX: x }], opacity: 0.7 }}>
      <Svg width={tam} height={tam * 0.5} viewBox="0 0 100 50">
        <Circle cx={28} cy={32} r={16} fill="#FFFFFF" />
        <Circle cx={50} cy={24} r={21} fill="#FFFFFF" />
        <Circle cx={74} cy={32} r={15} fill="#FFFFFF" />
        <Rect x={28} y={32} width={46} height={15} fill="#FFFFFF" />
      </Svg>
    </Animated.View>
  );
});

/** Una estrellita que brilla despacio. */
function Brillo({ x, y, tam, retraso, sinMov }: { x: number; y: number; tam: number; retraso: number; sinMov: boolean }) {
  const v = useState(() => new Animated.Value(sinMov ? 0.9 : 0.3))[0];
  useEffect(() => {
    if (sinMov) return;
    const a = Animated.loop(
      Animated.sequence([
        Animated.delay(retraso),
        Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: nativo }),
        Animated.timing(v, { toValue: 0.25, duration: 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: nativo }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [v, retraso, sinMov]);
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: x, top: y, opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.1] }) }] }}>
      <Svg width={tam} height={tam} viewBox="0 0 24 24">
        <Path d="M12 1 L14.6 9.4 L23 12 L14.6 14.6 L12 23 L9.4 14.6 L1 12 L9.4 9.4 Z" fill="#FFFFFF" />
      </Svg>
    </Animated.View>
  );
}

/* ───────── lo de arriba: Boti en su cielo ───────── */

function Escenario({ ancho, cielo, abiertos, total, rango, emocion, sinMov }: { ancho: number; cielo: string; abiertos: number; total: number; rango: string; emocion: DisparoEmocion | null; sinMov: boolean }) {
  const paletas = paletasDe(cielo);
  const alto = 268;
  const suelo = useState(() => new Animated.Value(sinMov ? 1 : 0))[0];
  useEffect(() => {
    if (sinMov) return;
    const a = Animated.spring(suelo, { toValue: 1, friction: 6, tension: 70, useNativeDriver: nativo });
    a.start();
    return () => a.stop();
  }, [suelo, sinMov]);
  return (
    <View style={{ height: alto, borderRadius: 28, overflow: 'hidden', backgroundColor: paletas[0][0] }}>
      <Svg width={ancho} height={alto} style={{ position: 'absolute', left: 0, top: 0 }}>
        <Defs>
          <LinearGradient id="cieloRegalos" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={paletas[1][0]} />
            <Stop offset="0.6" stopColor={paletas[2][1]} />
            <Stop offset="1" stopColor={paletas[0][1]} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={ancho} height={alto} fill="url(#cieloRegalos)" />
        <Rect x={0} y={alto - 38} width={ancho} height={38} fill="#FFFFFF" opacity={0.42} />
        <Rect x={0} y={alto - 38} width={ancho} height={3} fill="#FFFFFF" opacity={0.6} />
      </Svg>
      <Nube ancho={ancho} y={34} tam={86} seg={46} desde={0.12} sinMov={sinMov} />
      <Nube ancho={ancho} y={96} tam={60} seg={64} desde={0.62} sinMov={sinMov} />
      <Nube ancho={ancho} y={20} tam={52} seg={78} desde={0.86} sinMov={sinMov} />
      <Brillo x={ancho * 0.16} y={86} tam={16} retraso={0} sinMov={sinMov} />
      <Brillo x={ancho * 0.8} y={70} tam={13} retraso={600} sinMov={sinMov} />
      <Brillo x={ancho * 0.3} y={150} tam={11} retraso={1200} sinMov={sinMov} />
      <Brillo x={ancho * 0.7} y={170} tam={15} retraso={300} sinMov={sinMov} />
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: 4, alignItems: 'center', transform: [{ scale: suelo.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }, { translateY: suelo.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }], opacity: suelo }}>
        <View style={{ position: 'absolute', bottom: 10, width: 112, height: 12, borderRadius: 60, backgroundColor: '#14301F', opacity: 0.1 }} />
        <Boti pose="saludo" size={178} emocion={emocion} />
      </Animated.View>
      <View style={{ position: 'absolute', top: 14, left: 14, backgroundColor: 'rgba(255,255,255,0.88)', paddingHorizontal: 12, height: 30, borderRadius: 15, justifyContent: 'center' }}>
        <T size={12.5} weight={800} color={C.greenDark}>
          {rango}
        </T>
      </View>
      <View style={{ position: 'absolute', top: 14, right: 14, backgroundColor: 'rgba(255,255,255,0.88)', paddingHorizontal: 12, height: 30, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon name="gift" size={14} color={C.amberText} />
        <T size={12.5} weight={800} color={C.amberText}>
          {abiertos} de {total}
        </T>
      </View>
    </View>
  );
}

/* ───────── cada regalito ───────── */

/** Las ocho notas del juego como ocho barritas que suben; la que suena se ilumina. */
const COLOR_DE_SONIDO: Record<string, string> = { boti: C.green, cajita: '#E8687C', campanas: '#E0A02B', arpa: '#8E72D9', burbujas: '#4AAEE0' };

function Barritas({ id, sonando, bloqueado }: { id: string; sonando: number; bloqueado: boolean }) {
  const alturas = [14, 18, 22, 28, 34, 40, 46, 52];
  const color = COLOR_DE_SONIDO[id] ?? C.green;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 54 }}>
      {alturas.map((h, i) => (
        <View key={i} style={{ width: 8, height: h, borderRadius: 4, backgroundColor: sonando === i ? C.amber : bloqueado ? C.off : color, opacity: sonando === i ? 1 : bloqueado ? 0.8 : 0.55 + i * 0.055 }} />
      ))}
    </View>
  );
}

function VistaCielo({ id, ancho, bloqueado }: { id: string; ancho: number; bloqueado: boolean }) {
  const p = paletasDe(id);
  return (
    <View style={{ width: '100%', height: 72, borderRadius: 14, overflow: 'hidden', opacity: bloqueado ? 0.45 : 1 }}>
      <Svg width={ancho} height={72}>
        <Defs>
          <LinearGradient id={`c-${id}`} x1="0" y1="0" x2="1" y2="0">
            {p.map((par, i) => (
              <Stop key={i} offset={i / (p.length - 1)} stopColor={par[0]} />
            ))}
          </LinearGradient>
          <LinearGradient id={`b-${id}`} x1="0" y1="0" x2="1" y2="0">
            {p.map((par, i) => (
              <Stop key={i} offset={i / (p.length - 1)} stopColor={par[1]} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={ancho} height={44} fill={`url(#c-${id})`} />
        <Rect x={0} y={44} width={ancho} height={28} fill={`url(#b-${id})`} />
        <Circle cx={ancho * 0.22} cy={28} r={9} fill="#FFFFFF" opacity={0.7} />
        <Circle cx={ancho * 0.3} cy={30} r={12} fill="#FFFFFF" opacity={0.7} />
        <Circle cx={ancho * 0.72} cy={22} r={7} fill="#FFFFFF" opacity={0.6} />
      </Svg>
    </View>
  );
}

const TarjetaRegalo = memo(function TarjetaRegalo({
  regalo,
  ancho,
  abierto,
  puesto,
  nuevo,
  faltan,
  sonando,
  alTocar,
  indice,
  sinMov,
}: {
  regalo: Regalo;
  ancho: number;
  abierto: boolean;
  puesto: boolean;
  nuevo: boolean;
  faltan: number;
  sonando: number;
  alTocar: (r: Regalo) => void;
  indice: number;
  sinMov: boolean;
}) {
  const nombreRango = RANGOS[regalo.rango].nombre;
  const estado = puesto ? 'puesto' : abierto ? 'abierto' : 'cerrado';
  const etiqueta = `${regalo.nombre}. ${regalo.texto} ${estado === 'puesto' ? 'Lo traes puesto.' : estado === 'abierto' ? 'Toca para ponerlo.' : `Bloqueado: se abre con el rango ${nombreRango}, faltan ${faltan} puntos.`}`;
  return (
    <Aparece i={indice} sinMov={sinMov}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={etiqueta}
        accessibilityState={{ selected: puesto, disabled: false }}
        onPress={() => alTocar(regalo)}
        style={({ pressed }) => ({
          width: ancho,
          borderRadius: 22,
          backgroundColor: C.white,
          borderWidth: puesto ? 2.5 : 1,
          borderColor: puesto ? C.green : C.line,
          padding: 10,
          gap: 8,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        })}
      >
        <View style={{ height: 74, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: regalo.tipo === 'sonido' ? C.amberTint : regalo.tipo === 'sombrero' ? C.greenTint : C.grey }}>
          {regalo.tipo === 'sombrero' ? (
            <View style={{ opacity: abierto ? 1 : 0.42, marginTop: 2 }}>
              <Boti pose="saludo" size={78} animado={false} interactivo={false} sombrero={regalo.id === 'ninguno' ? null : regalo.id} />
            </View>
          ) : regalo.tipo === 'cielo' ? (
            <VistaCielo id={regalo.id} ancho={ancho - 20} bloqueado={!abierto} />
          ) : (
            <Barritas id={regalo.id} sonando={sonando} bloqueado={!abierto} />
          )}
          {!abierto ? (
            <View style={{ position: 'absolute', right: 6, top: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="lock" size={14} color={C.greyText} />
            </View>
          ) : null}
          {nuevo ? (
            <View style={{ position: 'absolute', left: 6, top: 6, backgroundColor: C.amber, borderRadius: 10, paddingHorizontal: 8, height: 20, justifyContent: 'center' }}>
              <T size={10.5} weight={800} color={C.amberDeep}>
                ¡Nuevo!
              </T>
            </View>
          ) : null}
        </View>
        <View style={{ gap: 1 }}>
          <T size={13.5} weight={800} numberOfLines={1} color={abierto ? C.ink : C.greyText}>
            {regalo.nombre}
          </T>
          <T size={11.5} lh={1.35} color={C.muted} numberOfLines={2} style={{ minHeight: 31 }}>
            {abierto ? regalo.texto : `Se abre con el rango «${nombreRango}».`}
          </T>
        </View>
        <View style={{ height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5, backgroundColor: puesto ? C.greenTint : abierto ? C.white : C.grey, borderWidth: abierto && !puesto ? 1 : 0, borderColor: C.input }}>
          {puesto ? <Icon name="check" size={13} color={C.greenDark} /> : null}
          <T size={12} weight={700} color={puesto ? C.greenDark : abierto ? C.ink : C.greyText}>
            {puesto ? 'Puesto' : abierto ? (regalo.tipo === 'sonido' ? 'Poner y oír' : 'Poner') : `Faltan ${faltan.toLocaleString('es-MX')} pts`}
          </T>
        </View>
      </Pressable>
    </Aparece>
  );
});

/* ───────── la pantalla ───────── */

export default function Regalitos() {
  const { width } = useWindowDimensions();
  const { ajustes, sonar } = useBoti();
  const { puesto, record } = useRegalitos();
  const sinMov = useSinMovimiento();
  const col = Math.min(width, COLUMNA_MAX) - 40;
  const anchoTarjeta = Math.floor((col - 12) / 2);

  const [emocion, setEmocion] = useState<DisparoEmocion | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [sonando, setSonando] = useState<{ id: string; nota: number }>({ id: '', nota: -1 });
  const [vistos, setVistos] = useState<string[] | null>(null);
  const relojes = useRef<ReturnType<typeof setTimeout>[]>([]);
  const idEmocion = useRef(0);

  const abiertos = useMemo(() => abiertosCon(record), [record]);
  const { total } = resumenDeRegalos(record);
  const rango = rangoDe(record);
  const siguiente = siguienteRango(record);
  const proximos = siguiente ? regalosNuevos(record, siguiente.desde) : [];

  // Lo que ya se vio: para marcar «¡Nuevo!» lo que se abrió desde la última vez.
  useEffect(() => {
    let vivo = true;
    AsyncStorage.getItem(CLAVE_VISTOS)
      .then((t) => {
        if (!vivo) return;
        try {
          const v: unknown = t ? JSON.parse(t) : [];
          setVistos(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
        } catch {
          setVistos([]);
        }
      })
      .catch(() => vivo && setVistos([]));
    return () => {
      vivo = false;
    };
  }, []);
  const abiertosClaves = useRef<string[]>([]);
  useEffect(() => {
    abiertosClaves.current = abiertos.map(clave);
  }, [abiertos]);
  useEffect(
    () => () => {
      relojes.current.forEach(clearTimeout);
      AsyncStorage.setItem(CLAVE_VISTOS, JSON.stringify(abiertosClaves.current)).catch(() => {});
    },
    [],
  );
  const esNuevo = useCallback((r: Regalo) => vistos !== null && r.rango > 0 && estaAbierto(r, record) && !vistos.includes(clave(r)), [vistos, record]);

  const emocionar = useCallback((tipo: DisparoEmocion['tipo']) => {
    idEmocion.current += 1;
    setEmocion({ tipo, id: idEmocion.current, sonido: false });
  }, []);

  const decirAviso = useCallback((texto: string) => {
    setAviso(texto);
    relojes.current.push(setTimeout(() => setAviso((a) => (a === texto ? null : a)), 3800));
  }, []);

  /** Las ocho notas del juego, una tras otra, con el instrumento de este regalo. */
  const probarNotas = useCallback(
    (id: string) => {
      relojes.current.forEach(clearTimeout);
      relojes.current = [];
      for (let i = 0; i < 8; i++) {
        relojes.current.push(
          setTimeout(() => {
            sonar(notaDePaquete(paqueteDe(id), i));
            setSonando({ id, nota: i });
          }, 130 * i),
        );
      }
      relojes.current.push(setTimeout(() => setSonando({ id: '', nota: -1 }), 130 * 8 + 250));
    },
    [sonar],
  );

  const alTocar = useCallback(
    (r: Regalo) => {
      if (!estaAbierto(r, record)) {
        emocionar('duda');
        const falta = faltanPuntos(r, record);
        decirAviso(`Este se abre con el rango «${RANGOS[r.rango].nombre}»: te faltan ${falta.toLocaleString('es-MX')} puntos en «Boti al vuelo».`);
        return;
      }
      const yaEstaba = puesto[r.tipo] === r.id;
      elegirRegalo(r);
      if (r.tipo === 'sonido') {
        probarNotas(r.id);
        if (!yaEstaba) emocionar('alegre');
        if (!ajustes.sonidos || !ajustes.activo) decirAviso('Para oír las notas, prende los «Sonidos suaves» de Boti en tu perfil.');
        return;
      }
      if (!yaEstaba) {
        emocionar(r.tipo === 'sombrero' ? 'alegre' : 'estrellas');
        sonar(r.tipo === 'sombrero' ? 'tintin' : 'arcoiris');
        decirAviso(r.tipo === 'sombrero' ? (r.id === 'ninguno' ? 'Boti, tal cual. ¡Así también te queremos!' : `¡Boti ya trae «${r.nombre}»!`) : `Tu cielo ahora es «${r.nombre}». Lo verás al jugar.`);
      }
    },
    [record, puesto, emocionar, decirAviso, probarNotas, sonar, ajustes.sonidos, ajustes.activo],
  );

  const avance = avanceDeRango(record);

  return (
    <Screen scroll={false} bottomInset>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ alignItems: 'center', paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <View style={{ width: '100%', maxWidth: COLUMNA_MAX, paddingHorizontal: 20, gap: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: -8, gap: 2 }}>
            <BackBtn />
            <View style={{ flex: 1 }}>
              <T size={24} weight={800} ls={-0.02} accessibilityRole="header">
                Regalitos de Boti
              </T>
            </View>
          </View>

          <Aparece i={0} sinMov={sinMov}>
            <Escenario ancho={col} cielo={puesto.cielo} abiertos={abiertos.length} total={total} rango={rango.nombre} emocion={emocion} sinMov={sinMov} />
          </Aparece>

          {aviso ? (
            <View accessibilityLiveRegion="polite" style={{ backgroundColor: C.amberTint, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 }}>
              <T size={13} lh={1.4} weight={600} color={C.amberText}>
                {aviso}
              </T>
            </View>
          ) : null}

          <Aparece i={1} sinMov={sinMov}>
            <Card r={22} style={{ padding: 16, gap: 10 }}>
              {siguiente ? (
                <>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                    <T size={14} weight={800}>
                      Siguiente rango: {siguiente.nombre}
                    </T>
                    <T size={12} color={C.muted}>
                      Tu récord: {record.toLocaleString('es-MX')}
                    </T>
                  </View>
                  <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(avance * 100) }} style={{ height: 12, borderRadius: 6, backgroundColor: C.greenTint, overflow: 'hidden' }}>
                    <View style={{ width: `${Math.max(avance * 100, 4)}%`, height: '100%', borderRadius: 6, backgroundColor: C.green }} />
                  </View>
                  <T size={12.5} lh={1.4} color={C.muted}>
                    Te faltan {Math.max(0, siguiente.desde - record).toLocaleString('es-MX')} puntos.{proximos.length > 0 ? ` Con ese rango se abre: ${proximos.map((p) => p.nombre).join(', ')}.` : ''}
                  </T>
                </>
              ) : (
                <T size={14} weight={700} lh={1.4} color={C.greenDark}>
                  ¡Abriste todos los regalitos! Eres el Rey del mercado.
                </T>
              )}
              <Btn label="Jugar «Boti al vuelo»" h={46} r={14} size={14.5} onPress={() => router.push('/juego')} />
            </Card>
          </Aparece>

          {TIPOS.map((grupo, g) => (
            <View key={grupo.tipo} style={{ gap: 10 }}>
              <View style={{ gap: 1 }}>
                <T size={17} weight={800} accessibilityRole="header">
                  {grupo.titulo}
                </T>
                <T size={12.5} color={C.muted}>
                  {grupo.ayuda}
                </T>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {regalosDe(grupo.tipo as TipoRegalo).map((r, i, lista) => (
                  <TarjetaRegalo
                    key={clave(r)}
                    regalo={r}
                    ancho={lista.length % 2 === 1 && i === lista.length - 1 ? col : anchoTarjeta}
                    abierto={estaAbierto(r, record)}
                    puesto={puesto[r.tipo] === r.id}
                    nuevo={esNuevo(r)}
                    faltan={faltanPuntos(r, record)}
                    sonando={sonando.id === r.id ? sonando.nota : -1}
                    alTocar={alTocar}
                    indice={2 + g * 3 + i}
                    sinMov={sinMov}
                  />
                ))}
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </Screen>
  );
}
