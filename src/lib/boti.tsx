import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import type { DisparoEmocion, EmocionBoti, PoseBoti } from '../ui/Boti';

/**
 * Boti, la mascota de Mercaboot: sus ajustes (se guardan en el teléfono), sus sonidos suaves y los mensajes
 * que dice. Cada persona decide si Boti está activo, si la acompaña en pantalla y si hace sonidos.
 */

export interface AjustesBoti {
  /** Interruptor general: apagado, Boti no se mueve, no suena, no habla ni acompaña (los dibujos quedan quietos). */
  activo: boolean;
  /** Boti flotando en la pantalla como compañero. */
  compania: boolean;
  /** Sonidos muy suaves al tocarlo y al avisar algo (vienen prendidos; cada quien los apaga si quiere). */
  sonidos: boolean;
  /** Que Boti ayude y recomiende según la pantalla, la hora y lo que pasa en la app (viene prendido). */
  consejos: boolean;
}

export type SonidoBoti =
  | 'toque'
  | 'risa'
  | 'hola'
  | 'confeti'
  | 'dormir'
  | 'aviso'
  // uno por cada objeto que Boti trae puesto
  | 'lupa'
  | 'gorro'
  | 'sombrero'
  | 'caja'
  | 'megafono'
  | 'cornetita'
  | 'pensando'
  | 'aplauso'
  // uno por cada emoción
  | 'brinco'
  | 'alegre'
  | 'enojo'
  | 'triste'
  | 'bostezo'
  | 'sorpresa'
  | 'enamorado'
  | 'baila'
  | 'giro'
  // sonidos «cute»: campanitas, burbujas, estrellitas y una cajita de música
  | 'campanita'
  | 'burbuja'
  | 'gotita'
  | 'estrella'
  | 'corazon'
  | 'arcoiris'
  | 'marimba'
  | 'cajita'
  // el entorno: la hora, el carrito, los pedidos, los mensajes y la señal
  | 'manana'
  | 'tarde'
  | 'noche'
  | 'carrito'
  | 'pedido'
  | 'mensaje'
  | 'ups'
  | 'conectado'
  | 'sinsenal'
  | 'tienda'
  | 'oferta'
  // el juego «Boti al vuelo»: ocho notas que suben, la estrella dorada, el golpe, el fin, el récord y el nivel
  | 'nota1'
  | 'nota2'
  | 'nota3'
  | 'nota4'
  | 'nota5'
  | 'nota6'
  | 'nota7'
  | 'nota8'
  | 'dorado'
  | 'golpe'
  | 'fin'
  | 'record'
  | 'nivel'
  // paquetes de notas del juego (regalitos de Boti): las mismas ocho notas con otro instrumento
  | 'cajita1'
  | 'cajita2'
  | 'cajita3'
  | 'cajita4'
  | 'cajita5'
  | 'cajita6'
  | 'cajita7'
  | 'cajita8'
  | 'campanas1'
  | 'campanas2'
  | 'campanas3'
  | 'campanas4'
  | 'campanas5'
  | 'campanas6'
  | 'campanas7'
  | 'campanas8'
  | 'arpa1'
  | 'arpa2'
  | 'arpa3'
  | 'arpa4'
  | 'arpa5'
  | 'arpa6'
  | 'arpa7'
  | 'arpa8'
  | 'burbujas1'
  | 'burbujas2'
  | 'burbujas3'
  | 'burbujas4'
  | 'burbujas5'
  | 'burbujas6'
  | 'burbujas7'
  | 'burbujas8'
  // más variedad: uno por cada emoción nueva y varios «pop» para los toques
  | 'jajaja'
  | 'hmm'
  | 'lengua'
  | 'susto'
  | 'mareo'
  | 'beso'
  | 'orgullo'
  | 'animo'
  | 'suspiro'
  | 'fuerte'
  | 'pop1'
  | 'pop2'
  | 'pop3'
  | 'pop4'
  | 'boing'
  | 'plink'
  | 'tintin'
  | 'chispa'
  | 'silbido'
  | 'tada';

/** Los sonidos van guardados dentro de la app (assets/sonidos); cada uno se carga la primera vez que suena. */
const ARCHIVOS: Record<SonidoBoti, number> = {
  toque: require('../../assets/sonidos/toque.wav'),
  risa: require('../../assets/sonidos/risa.wav'),
  hola: require('../../assets/sonidos/hola.wav'),
  confeti: require('../../assets/sonidos/confeti.wav'),
  dormir: require('../../assets/sonidos/dormir.wav'),
  aviso: require('../../assets/sonidos/aviso.wav'),
  lupa: require('../../assets/sonidos/lupa.wav'),
  gorro: require('../../assets/sonidos/gorro.wav'),
  sombrero: require('../../assets/sonidos/sombrero.wav'),
  caja: require('../../assets/sonidos/caja.wav'),
  megafono: require('../../assets/sonidos/megafono.wav'),
  cornetita: require('../../assets/sonidos/cornetita.wav'),
  pensando: require('../../assets/sonidos/pensando.wav'),
  aplauso: require('../../assets/sonidos/aplauso.wav'),
  brinco: require('../../assets/sonidos/brinco.wav'),
  alegre: require('../../assets/sonidos/alegre.wav'),
  enojo: require('../../assets/sonidos/enojo.wav'),
  triste: require('../../assets/sonidos/triste.wav'),
  bostezo: require('../../assets/sonidos/bostezo.wav'),
  sorpresa: require('../../assets/sonidos/sorpresa.wav'),
  enamorado: require('../../assets/sonidos/enamorado.wav'),
  baila: require('../../assets/sonidos/baila.wav'),
  giro: require('../../assets/sonidos/giro.wav'),
  campanita: require('../../assets/sonidos/campanita.wav'),
  burbuja: require('../../assets/sonidos/burbuja.wav'),
  gotita: require('../../assets/sonidos/gotita.wav'),
  estrella: require('../../assets/sonidos/estrella.wav'),
  corazon: require('../../assets/sonidos/corazon.wav'),
  arcoiris: require('../../assets/sonidos/arcoiris.wav'),
  marimba: require('../../assets/sonidos/marimba.wav'),
  cajita: require('../../assets/sonidos/cajita.wav'),
  manana: require('../../assets/sonidos/manana.wav'),
  tarde: require('../../assets/sonidos/tarde.wav'),
  noche: require('../../assets/sonidos/noche.wav'),
  carrito: require('../../assets/sonidos/carrito.wav'),
  pedido: require('../../assets/sonidos/pedido.wav'),
  mensaje: require('../../assets/sonidos/mensaje.wav'),
  ups: require('../../assets/sonidos/ups.wav'),
  conectado: require('../../assets/sonidos/conectado.wav'),
  sinsenal: require('../../assets/sonidos/sinsenal.wav'),
  tienda: require('../../assets/sonidos/tienda.wav'),
  oferta: require('../../assets/sonidos/oferta.wav'),
  nota1: require('../../assets/sonidos/nota1.wav'),
  nota2: require('../../assets/sonidos/nota2.wav'),
  nota3: require('../../assets/sonidos/nota3.wav'),
  nota4: require('../../assets/sonidos/nota4.wav'),
  nota5: require('../../assets/sonidos/nota5.wav'),
  nota6: require('../../assets/sonidos/nota6.wav'),
  nota7: require('../../assets/sonidos/nota7.wav'),
  nota8: require('../../assets/sonidos/nota8.wav'),
  dorado: require('../../assets/sonidos/dorado.wav'),
  golpe: require('../../assets/sonidos/golpe.wav'),
  fin: require('../../assets/sonidos/fin.wav'),
  record: require('../../assets/sonidos/record.wav'),
  nivel: require('../../assets/sonidos/nivel.wav'),
  cajita1: require('../../assets/sonidos/cajita1.wav'),
  cajita2: require('../../assets/sonidos/cajita2.wav'),
  cajita3: require('../../assets/sonidos/cajita3.wav'),
  cajita4: require('../../assets/sonidos/cajita4.wav'),
  cajita5: require('../../assets/sonidos/cajita5.wav'),
  cajita6: require('../../assets/sonidos/cajita6.wav'),
  cajita7: require('../../assets/sonidos/cajita7.wav'),
  cajita8: require('../../assets/sonidos/cajita8.wav'),
  campanas1: require('../../assets/sonidos/campanas1.wav'),
  campanas2: require('../../assets/sonidos/campanas2.wav'),
  campanas3: require('../../assets/sonidos/campanas3.wav'),
  campanas4: require('../../assets/sonidos/campanas4.wav'),
  campanas5: require('../../assets/sonidos/campanas5.wav'),
  campanas6: require('../../assets/sonidos/campanas6.wav'),
  campanas7: require('../../assets/sonidos/campanas7.wav'),
  campanas8: require('../../assets/sonidos/campanas8.wav'),
  arpa1: require('../../assets/sonidos/arpa1.wav'),
  arpa2: require('../../assets/sonidos/arpa2.wav'),
  arpa3: require('../../assets/sonidos/arpa3.wav'),
  arpa4: require('../../assets/sonidos/arpa4.wav'),
  arpa5: require('../../assets/sonidos/arpa5.wav'),
  arpa6: require('../../assets/sonidos/arpa6.wav'),
  arpa7: require('../../assets/sonidos/arpa7.wav'),
  arpa8: require('../../assets/sonidos/arpa8.wav'),
  burbujas1: require('../../assets/sonidos/burbujas1.wav'),
  burbujas2: require('../../assets/sonidos/burbujas2.wav'),
  burbujas3: require('../../assets/sonidos/burbujas3.wav'),
  burbujas4: require('../../assets/sonidos/burbujas4.wav'),
  burbujas5: require('../../assets/sonidos/burbujas5.wav'),
  burbujas6: require('../../assets/sonidos/burbujas6.wav'),
  burbujas7: require('../../assets/sonidos/burbujas7.wav'),
  burbujas8: require('../../assets/sonidos/burbujas8.wav'),
  jajaja: require('../../assets/sonidos/jajaja.wav'),
  hmm: require('../../assets/sonidos/hmm.wav'),
  lengua: require('../../assets/sonidos/lengua.wav'),
  susto: require('../../assets/sonidos/susto.wav'),
  mareo: require('../../assets/sonidos/mareo.wav'),
  beso: require('../../assets/sonidos/beso.wav'),
  orgullo: require('../../assets/sonidos/orgullo.wav'),
  animo: require('../../assets/sonidos/animo.wav'),
  suspiro: require('../../assets/sonidos/suspiro.wav'),
  fuerte: require('../../assets/sonidos/fuerte.wav'),
  pop1: require('../../assets/sonidos/pop1.wav'),
  pop2: require('../../assets/sonidos/pop2.wav'),
  pop3: require('../../assets/sonidos/pop3.wav'),
  pop4: require('../../assets/sonidos/pop4.wav'),
  boing: require('../../assets/sonidos/boing.wav'),
  plink: require('../../assets/sonidos/plink.wav'),
  tintin: require('../../assets/sonidos/tintin.wav'),
  chispa: require('../../assets/sonidos/chispa.wav'),
  silbido: require('../../assets/sonidos/silbido.wav'),
  tada: require('../../assets/sonidos/tada.wav'),
};

/** Un botón que Boti pone en su globo: lleva a otra pantalla de la app (por ejemplo «Pregúntame» o «Ver tienda»). */
export interface AccionBoti {
  texto: string;
  ruta: string;
}

export interface MensajeBoti {
  id: number;
  texto: string;
  pose: PoseBoti;
  /** Cuánto se queda el globo en pantalla, en milisegundos. */
  ms: number;
  accion?: AccionBoti;
}

interface OpcionesDecir {
  pose?: PoseBoti;
  /** Con una emoción, reemplaza el sonido de la emoción (por ejemplo la campanita de la tienda en vez del de «alegre»). */
  sonido?: SonidoBoti;
  /** Una emoción que Boti hace mientras lo dice (trae su propio sonido). */
  emocion?: EmocionBoti;
  /** Cuánto se queda el globo en pantalla, en milisegundos. */
  ms?: number;
  /** Un botón en el globo que abre otra pantalla. */
  accion?: AccionBoti;
}

interface CtxBoti {
  ajustes: AjustesBoti;
  listo: boolean;
  cambiar: (parcial: Partial<AjustesBoti>) => void;
  sonar: (s: SonidoBoti) => void;
  mensaje: MensajeBoti | null;
  decir: (texto: string, op?: OpcionesDecir) => void;
  callar: () => void;
  /** La última emoción que se le pidió a Boti (el compañero flotante la actúa una vez). */
  emocion: DisparoEmocion | null;
  /** Hace una emoción; con «sonido» suena ese en lugar del suyo (o ninguno, con `false`). */
  emocionar: (tipo: EmocionBoti, sonido?: SonidoBoti | false) => void;
}

const POR_DEFECTO: AjustesBoti = { activo: true, compania: true, sonidos: true, consejos: true };
const CLAVE = 'mercaboot:boti:v1';
/** Muy bajito a propósito: Boti es un compañero, no una alarma. */
const VOLUMEN = 0.3;

const sinProveedor: CtxBoti = {
  ajustes: POR_DEFECTO,
  listo: true,
  cambiar: () => {},
  sonar: () => {},
  mensaje: null,
  decir: () => {},
  callar: () => {},
  emocion: null,
  emocionar: () => {},
};

const Contexto = createContext<CtxBoti>(sinProveedor);

/** Un id distinto para cada mensaje, para que el globo se vuelva a mostrar aunque el texto se repita. */
let ultimoId = 0;

/** Los reproductores ya creados, por nombre. Se crean al primer uso para no gastar memoria de más. */
const jugadores = new Map<SonidoBoti, AudioPlayer>();
/** Cuándo sonó cada uno por última vez, para que no se encimen si lo tocan muy rápido. */
const ultimaVez = new Map<SonidoBoti, number>();

/** Reproduce un sonido desde el principio y bajito. */
function reproducir(nombre: SonidoBoti) {
  const ahora = Date.now();
  if (ahora - (ultimaVez.get(nombre) ?? 0) < 90) return;
  ultimaVez.set(nombre, ahora);
  let j = jugadores.get(nombre);
  if (!j) {
    j = createAudioPlayer(ARCHIVOS[nombre]);
    jugadores.set(nombre, j);
  }
  j.volume = VOLUMEN;
  void j.seekTo(0);
  j.play();
}

function soltarSonidos() {
  jugadores.forEach((j) => {
    try {
      j.remove();
    } catch {
      // ya estaba liberado
    }
  });
  jugadores.clear();
}

export const useBoti = () => useContext(Contexto);

export function BotiProvider({ children }: { children: React.ReactNode }) {
  const [ajustes, setAjustes] = useState<AjustesBoti>(POR_DEFECTO);
  const [listo, setListo] = useState(false);
  const [mensaje, setMensaje] = useState<MensajeBoti | null>(null);

  const [emocion, setEmocion] = useState<DisparoEmocion | null>(null);

  // Cargar lo que la persona eligió la última vez.
  useEffect(() => {
    let vivo = true;
    AsyncStorage.getItem(CLAVE)
      .then((t) => {
        if (!vivo || !t) return;
        const v = JSON.parse(t) as Partial<AjustesBoti>;
        setAjustes({
          activo: typeof v.activo === 'boolean' ? v.activo : POR_DEFECTO.activo,
          compania: typeof v.compania === 'boolean' ? v.compania : POR_DEFECTO.compania,
          sonidos: typeof v.sonidos === 'boolean' ? v.sonidos : POR_DEFECTO.sonidos,
          consejos: typeof v.consejos === 'boolean' ? v.consejos : POR_DEFECTO.consejos,
        });
      })
      .catch(() => {})
      .finally(() => {
        if (vivo) setListo(true);
      });
    // Si el teléfono está en silencio, Boti también; y no interrumpe la música de nadie.
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
    return () => {
      vivo = false;
      soltarSonidos();
    };
  }, []);

  const cambiar = useCallback((parcial: Partial<AjustesBoti>) => {
    setAjustes((previos) => {
      const nuevos = { ...previos, ...parcial };
      AsyncStorage.setItem(CLAVE, JSON.stringify(nuevos)).catch(() => {});
      return nuevos;
    });
  }, []);

  const sonar = useCallback(
    (s: SonidoBoti) => {
      if (!ajustes.activo || !ajustes.sonidos) return;
      try {
        reproducir(s);
      } catch {
        // En la web el navegador no deja sonar antes del primer toque; no pasa nada.
      }
    },
    [ajustes.activo, ajustes.sonidos],
  );

  const callar = useCallback(() => setMensaje(null), []);

  const decir = useCallback(
    (texto: string, op?: OpcionesDecir) => {
      if (!ajustes.activo || !ajustes.compania) return;
      ultimoId += 1;
      setMensaje({ id: ultimoId, texto, pose: op?.pose ?? 'saludo', ms: op?.ms ?? 6000, accion: op?.accion });
      if (op?.emocion) setEmocion({ tipo: op.emocion, id: ultimoId, sonido: op.sonido });
      else if (op?.sonido) sonar(op.sonido);
    },
    [ajustes.activo, ajustes.compania, sonar],
  );

  const emocionar = useCallback(
    (tipo: EmocionBoti, sonido?: SonidoBoti | false) => {
      if (!ajustes.activo || !ajustes.compania) return;
      ultimoId += 1;
      setEmocion({ tipo, id: ultimoId, sonido });
    },
    [ajustes.activo, ajustes.compania],
  );

  // El globo se quita solo después de un rato.
  useEffect(() => {
    if (!mensaje) return;
    const reloj = setTimeout(() => setMensaje(null), mensaje.ms);
    return () => clearTimeout(reloj);
  }, [mensaje]);

  // Una emoción pedida solo vale un momento: así no se repite si la pantalla de Boti se vuelve a armar.
  useEffect(() => {
    if (!emocion) return;
    const reloj = setTimeout(() => setEmocion(null), 2500);
    return () => clearTimeout(reloj);
  }, [emocion]);

  // Si se apaga a Boti, el globo no se muestra.
  const visible = ajustes.activo && ajustes.compania ? mensaje : null;

  const valor = useMemo<CtxBoti>(
    () => ({ ajustes, listo, cambiar, sonar, mensaje: visible, decir, callar, emocion, emocionar }),
    [ajustes, listo, cambiar, sonar, visible, decir, callar, emocion, emocionar],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
