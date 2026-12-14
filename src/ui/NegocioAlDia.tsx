import React, { useCallback, useEffect, useState } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import Svg, { Circle, Path } from 'react-native-svg';
import { useBoti } from '../lib/boti';
import { faltaEnLaBase, textoError } from '../lib/nube';
import {
  diaDeHoy,
  estadoDeFila,
  nivelNuevo,
  RACHA_VACIA,
  restaDias,
  semanaDe,
  sumaDias,
  vistaDeRacha,
  type DiaDeLaSemana,
  type EstadoRacha,
  type VistaRacha,
} from '../lib/rachaNegocio';
import { supabase } from '../lib/supabase';
import { useSinMovimiento } from '../lib/usarSinMovimiento';
import { useAhora } from '../lib/usarAhora';
import { useStore } from '../store';
import { Boti, type DisparoEmocion } from './Boti';
import { Icon } from './Icon';
import { Btn, Card } from './kit';
import { T } from './T';
import { C } from './theme';

/**
 * «Negocio al día»: la tarjeta del inicio del comerciante. Dice cuántos días seguidos lleva con su lista al día, dibuja su semana,
 * le muestra cuánto falta para el siguiente nivel y le deja confirmar «Hoy todo sigue igual». Los clientes ven el sello «Al día» en su negocio.
 * La cuenta la hace la base de datos (ver lib/rachaNegocio.ts y supabase/actualizacion-v2-racha.sql); aquí solo se lee y se muestra.
 * Todo se mueve despacito y se queda quieto con «reducir movimiento». Se ve bien también sin internet (con lo último que se supo).
 * Autor: José David Pérez Miguel
 */

const nativo = Platform.OS !== 'web';
const claveVisto = (negocioId: string) => `mercaboot:racha:visto:${negocioId}`;

/* ───────── pedacitos ───────── */

/** La llama de la racha: parpadea despacito cuando la racha está viva. */
function Llama({ viva, tam = 42, sinMov }: { viva: boolean; tam?: number; sinMov: boolean }) {
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (!viva || sinMov) return;
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 520, easing: Easing.inOut(Easing.sin), useNativeDriver: nativo }),
        Animated.timing(v, { toValue: 0, duration: 640, easing: Easing.inOut(Easing.sin), useNativeDriver: nativo }),
      ]),
    );
    a.start();
    return () => {
      a.stop();
      v.setValue(0);
    };
  }, [viva, sinMov, v]);
  return (
    <Animated.View style={{ transformOrigin: '50% 100%', transform: [{ scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) }, { scaleX: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.95] }) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['-2deg', '2deg'] }) }] }}>
      <Svg width={tam} height={tam} viewBox="0 0 24 24">
        <Path d="M12 1.6 C12.4 5 8.6 6.8 6.6 10.4 C4.8 13.6 5.6 18 9 20.6 C10.2 21.5 11.2 21.8 12 21.8 C12.8 21.8 13.8 21.5 15 20.6 C18.4 18 19.2 13.6 17.4 10.4 C16.6 9 15.8 8.2 15.2 7 C14.4 8.4 13.8 9 13 9.2 C13.6 6.6 13.2 3.8 12 1.6 Z" fill={viva ? '#F2A33A' : '#D5D9D2'} stroke={viva ? '#C97D12' : '#B6BBB3'} strokeWidth={1.2} strokeLinejoin="round" />
        <Path d="M12 21 C9.6 21 8 19.2 8 17.2 C8 15.2 9.6 14.2 10.6 12.4 C11 13.4 11.8 13.8 12.4 14.6 C13.2 15.4 16 16.2 16 17.4 C16 19.4 14.4 21 12 21 Z" fill={viva ? '#FFD978' : '#ECEEEA'} />
        <Circle cx={11.4} cy={17.6} r={1.5} fill={viva ? '#FFF3D6' : '#FFFFFF'} opacity={0.9} />
      </Svg>
    </Animated.View>
  );
}

/** Una lunita para el día de descanso. */
function Luna({ tam = 15, color = C.amberText }: { tam?: number; color?: string }) {
  return (
    <Svg width={tam} height={tam} viewBox="0 0 24 24">
      <Path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5z" fill={color} />
    </Svg>
  );
}

/** Un día de la semana: palomita verde si contó, lunita si fue de descanso, círculo punteado si hoy todavía falta. */
function Dia({ d, i, sinMov, brinca }: { d: DiaDeLaSemana; i: number; sinMov: boolean; brinca: boolean }) {
  const v = useState(() => new Animated.Value(sinMov ? 1 : 0))[0];
  const pulso = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (sinMov) return;
    const a = Animated.spring(v, { toValue: 1, delay: 120 + i * 70, friction: 5, tension: 130, useNativeDriver: nativo });
    a.start();
    return () => a.stop();
  }, [v, i, sinMov]);
  // Cuando hoy acaba de contar, su círculo da un brinquito.
  useEffect(() => {
    if (!brinca || sinMov) return;
    pulso.setValue(0);
    const a = Animated.sequence([
      Animated.timing(pulso, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: nativo }),
      Animated.spring(pulso, { toValue: 0, friction: 4, tension: 160, useNativeDriver: nativo }),
    ]);
    a.start();
    return () => a.stop();
  }, [brinca, sinMov, pulso]);
  const fondo = d.hecho ? C.green : d.descanso ? C.amberTint : C.white;
  const borde = d.hecho ? C.green : d.descanso ? C.amber : d.hoy ? C.amber : C.input;
  const estado = d.hecho ? 'contó' : d.descanso ? 'día de descanso' : d.hoy ? 'todavía falta hoy' : 'sin actualizar';
  return (
    <View accessible accessibilityLabel={`${d.hoy ? 'Hoy' : d.letra}: ${estado}`} style={{ alignItems: 'center', gap: 6, flex: 1 }}>
      <T size={11.5} weight={d.hoy ? 800 : 600} color={d.hoy ? C.greenDark : C.muted}>
        {d.hoy ? 'Hoy' : d.letra}
      </T>
      <Animated.View
        style={{
          width: 34,
          height: 34,
          borderRadius: 17,
          backgroundColor: fondo,
          borderWidth: d.hecho ? 0 : 2,
          borderColor: borde,
          borderStyle: !d.hecho && !d.descanso && d.hoy ? 'dashed' : 'solid',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: v,
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }, { scale: pulso.interpolate({ inputRange: [0, 1], outputRange: [1, 1.28] }) }],
        }}
      >
        {d.hecho ? <Icon name="check" size={17} color={C.white} /> : d.descanso ? <Luna /> : null}
      </Animated.View>
    </View>
  );
}

/* ───────── la tarjeta (solo dibuja; no sabe de la base de datos) ───────── */

export function TarjetaRacha({
  vista,
  semana,
  enviando = false,
  error = null,
  celebracion = null,
  emocion = null,
  alConfirmar,
  sinMov = false,
  brincaHoy = false,
}: {
  vista: VistaRacha;
  semana: DiaDeLaSemana[];
  enviando?: boolean;
  error?: string | null;
  /** Un mensaje de fiesta (por ejemplo, al llegar a un nivel nuevo). */
  celebracion?: string | null;
  emocion?: DisparoEmocion | null;
  alConfirmar: () => void;
  sinMov?: boolean;
  brincaHoy?: boolean;
}) {
  const viva = vista.racha > 0;
  const alto = vista.nivel && vista.nivel.desde >= 14;
  const pose = vista.situacion === 'hoy-listo' ? 'aplauso' : 'saludo';
  return (
    <Card r={24} style={{ padding: 16, gap: 14, overflow: 'hidden' }}>
      {/* arriba: Boti, la racha y el nivel */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: viva ? C.amberTint : C.greenTint, alignItems: 'center', justifyContent: 'center' }}>
          <Boti pose={pose} size={68} emocion={emocion} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <T size={15} weight={800} accessibilityRole="header">
            Negocio al día
          </T>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }} accessible accessibilityLabel={`${vista.racha} ${vista.racha === 1 ? 'día' : 'días'} seguidos`}>
            <Llama viva={viva} sinMov={sinMov} />
            <T size={38} weight={800} ls={-0.02} color={viva ? C.ink : C.muted} style={{ lineHeight: 42 }}>
              {vista.racha}
            </T>
            <T size={14} weight={700} color={C.muted} style={{ paddingBottom: 6 }}>
              {vista.racha === 1 ? 'día seguido' : 'días seguidos'}
            </T>
          </View>
          {vista.nivel ? (
            <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, height: 22, borderRadius: 11, justifyContent: 'center', backgroundColor: alto ? C.amberTint : C.greenTint }}>
              <T size={11.5} weight={800} color={alto ? C.amberText : C.greenDark}>
                {vista.nivel.nombre}
              </T>
            </View>
          ) : null}
        </View>
      </View>

      {celebracion ? (
        <View accessibilityLiveRegion="polite" style={{ backgroundColor: C.amberTint, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 }}>
          <T size={13.5} weight={800} lh={1.35} color={C.amberDeep} style={{ textAlign: 'center' }}>
            {celebracion}
          </T>
        </View>
      ) : null}

      {/* la semana */}
      <View style={{ flexDirection: 'row', gap: 2 }}>
        {semana.map((d, i) => (
          <Dia key={d.dia} d={d} i={i} sinMov={sinMov} brinca={brincaHoy && d.hoy} />
        ))}
      </View>

      {/* cuánto falta para el siguiente nivel */}
      <View style={{ gap: 6 }}>
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(vista.avance * 100) }} style={{ height: 10, borderRadius: 5, backgroundColor: C.greenTint, overflow: 'hidden' }}>
          <View style={{ width: `${Math.max(viva ? vista.avance * 100 : 0, viva ? 5 : 0)}%`, height: '100%', borderRadius: 5, backgroundColor: C.green }} />
        </View>
        <T size={12.5} lh={1.4} color={C.muted}>
          {!viva
            ? 'Con 3 días seguidos tus clientes ven el sello «Al día» en tu negocio.'
            : vista.siguiente
              ? `${vista.faltan === 1 ? 'Falta 1 día' : `Faltan ${vista.faltan} días`} para «${vista.siguiente.nombre}»${vista.siguiente.desde === 3 ? ' y el sello que ven tus clientes' : ''}.`
              : '¡Llegaste al nivel más alto! Tus clientes ven que eres de toda confianza.'}
          {vista.mejor > vista.racha ? ` Tu mejor racha: ${vista.mejor}.` : ''}
        </T>
      </View>

      <View style={{ backgroundColor: C.greenTint, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 }}>
        <T size={13} lh={1.4} weight={600} color={C.greenDark}>
          {vista.mensaje}
        </T>
      </View>

      {vista.situacion === 'hoy-listo' ? (
        <View accessible accessibilityLabel="Hoy ya está listo" style={{ height: 46, borderRadius: 14, backgroundColor: C.greenTint, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Icon name="check" size={18} color={C.greenDark} />
          <T size={14.5} weight={800} color={C.greenDark}>
            ¡Listo por hoy!
          </T>
        </View>
      ) : (
        <Btn label={enviando ? 'Guardando…' : 'Hoy todo sigue igual'} h={46} r={14} size={14.5} disabled={enviando} onPress={alConfirmar} />
      )}

      {error ? (
        <T size={12.5} lh={1.4} weight={600} color={C.red} accessibilityLiveRegion="polite">
          {error}
        </T>
      ) : null}

      <T size={11.5} lh={1.4} color={C.muted}>
        Cuenta cuando cambias un producto, publicas un aviso o tocas el botón. Si un día no puedes, Boti te perdona uno por semana.
      </T>
    </Card>
  );
}

/* ───────── con los datos de la cuenta ───────── */

/** Se queda con el estado más nuevo de los dos (el que tenga el día más reciente). */
function masReciente(a: EstadoRacha, b: EstadoRacha | null): EstadoRacha {
  if (!b) return a;
  if (a.ultimo === null) return b;
  if (b.ultimo === null) return a;
  return restaDias(b.ultimo, a.ultimo) > 0 ? b : a;
}

/** Una fiesta chiquita: la racha subió (más grande si se llegó a un nivel nuevo). */
interface Fiesta {
  id: number;
  texto: string;
  fuerte: boolean;
}

/** Lo más nuevo de la base de datos: la racha del negocio y los días de las últimas dos semanas (`null` si no se pudo leer). */
async function leerRacha(negocioId: string): Promise<{ estado: EstadoRacha | null; dias: string[] | null }> {
  try {
    const [fila, lista] = await Promise.all([
      supabase.from('negocios').select('racha_dias,racha_mejor,racha_ultimo,racha_descanso').eq('id', negocioId).maybeSingle(),
      supabase.from('negocio_dias_al_dia').select('dia').eq('negocio_id', negocioId).gte('dia', sumaDias(diaDeHoy(), -13)),
    ]);
    return {
      estado: fila.error || !fila.data ? null : estadoDeFila(fila.data),
      dias: lista.error || !lista.data ? null : (lista.data as { dia: string }[]).map((x) => x.dia),
    };
  } catch {
    // Sin internet: se queda lo último que se supo.
    return { estado: null, dias: null };
  }
}

/**
 * Compara la racha de ahora con la última que se vio en este teléfono: si subió, hay fiesta (más grande si llegó a un nivel nuevo).
 * La primera vez solo se anota, para no festejar una racha que ya traía.
 */
async function revisarFiesta(negocioId: string, viva: number): Promise<Fiesta | null> {
  let antes: number | null = null;
  try {
    const t = await AsyncStorage.getItem(claveVisto(negocioId));
    const v: unknown = t ? JSON.parse(t) : null;
    antes = v && typeof v === 'object' && typeof (v as { racha?: unknown }).racha === 'number' ? (v as { racha: number }).racha : null;
  } catch {
    antes = null;
  }
  if (antes !== viva) AsyncStorage.setItem(claveVisto(negocioId), JSON.stringify({ racha: viva })).catch(() => {});
  if (antes === null || viva <= antes) return null;
  const nivel = nivelNuevo(antes, viva);
  return { id: Date.now(), texto: nivel ? nivel.texto : `¡Racha de ${viva} ${viva === 1 ? 'día' : 'días'}! Sigue así.`, fuerte: !!nivel };
}

export function NegocioAlDia() {
  const { negocio, estadoRed } = useStore();
  const { sonar } = useBoti();
  const sinMov = useSinMovimiento();
  const ahora = useAhora(60);
  const hoy = diaDeHoy(ahora);

  const [propio, setPropio] = useState<EstadoRacha | null>(null);
  const [dias, setDias] = useState<string[] | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fiesta, setFiesta] = useState<Fiesta | null>(null);

  const negocioId = negocio?.id ?? null;
  const estado = masReciente(negocio?.racha ?? RACHA_VACIA, propio);
  const vista = vistaDeRacha(estado, hoy);
  const semana = semanaDe(estado, hoy, dias);
  const rachaViva = vista.racha;
  const fiestaId = fiesta?.id ?? null;

  // Al abrir la pantalla y al volver a ella se lee lo más nuevo.
  useFocusEffect(
    useCallback(() => {
      if (!negocioId) return;
      let vivo = true;
      void leerRacha(negocioId).then((r) => {
        if (!vivo) return;
        if (r.estado) setPropio(r.estado);
        if (r.dias) setDias(r.dias);
      });
      return () => {
        vivo = false;
      };
    }, [negocioId, setPropio, setDias]),
  );

  // Cuando la racha sube (por confirmar aquí, o porque se cambió un producto en otro lado) hay fiesta, con su sonido.
  useEffect(() => {
    if (!negocioId) return;
    let vivo = true;
    void revisarFiesta(negocioId, rachaViva).then((f) => {
      if (!vivo || !f) return;
      setFiesta(f);
      sonar(f.fuerte ? 'record' : 'tada');
    });
    return () => {
      vivo = false;
    };
  }, [negocioId, rachaViva, sonar]);

  // La fiesta se quita sola.
  useEffect(() => {
    if (fiestaId === null) return;
    const t = setTimeout(() => setFiesta(null), 6500);
    return () => clearTimeout(t);
  }, [fiestaId]);

  async function confirmar() {
    if (enviando) return;
    setEnviando(true);
    setError(null);
    try {
      const { data, error: e } = await supabase.rpc('confirmar_al_dia');
      if (e) throw e;
      const fila = (Array.isArray(data) ? data[0] : data) as { racha?: number; mejor?: number; ultimo?: string; descanso?: string | null } | null;
      if (!fila) throw new Error('Sin respuesta');
      setPropio(estadoDeFila({ racha_dias: fila.racha, racha_mejor: fila.mejor, racha_ultimo: fila.ultimo, racha_descanso: fila.descanso }));
      // De paso se leen los días, para que la semana muestre la palomita de hoy.
      if (negocioId) {
        const r = await leerRacha(negocioId);
        if (r.dias) setDias(r.dias);
      }
    } catch (e) {
      setError(faltaEnLaBase(e) ? 'Esta función todavía no está disponible en tu base de datos. Inténtalo más tarde.' : estadoRed === 'sin-internet' ? 'Sin internet no se puede guardar. Inténtalo cuando vuelva.' : textoError(e));
    } finally {
      setEnviando(false);
    }
  }

  // Si la base de datos todavía no tiene la racha (versión anterior), la tarjeta no se muestra: no hay nada que confirmar.
  if (!negocio || (negocio.racha === undefined && propio === null)) return null;
  const emocion: DisparoEmocion | null = fiesta ? { tipo: fiesta.fuerte ? 'celebra' : 'alegre', id: fiesta.id, sonido: false } : null;
  return (
    <TarjetaRacha
      vista={vista}
      semana={semana}
      enviando={enviando}
      error={error}
      celebracion={fiesta?.texto ?? null}
      emocion={emocion}
      alConfirmar={() => void confirmar()}
      sinMov={sinMov}
      brincaHoy={fiesta !== null}
    />
  );
}
