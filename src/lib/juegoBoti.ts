/**
 * «Boti al vuelo»: el minijuego que Boti ofrece cuando no hay internet (y que también se puede jugar con señal).
 * Boti se mueve de lado a lado para atrapar lo rico que cae del mercado (tomates, quesillo, tortillas, pan de yema…) y esquivar
 * las nubes enojadas. Cada cosa seguida sube la racha y la nota que suena; la estrella dorada da «modo dulce»; un corazón regala
 * una vida. Cada 12 cosas atrapadas sube de nivel (más rápido, más nubes) y el cielo cambia de color, del día a la noche.
 *
 * Aquí está solo la lógica, sin pantallas ni sonido: se puede probar con Node (`pruebas/juego-boti.test.mjs`) y siempre
 * da lo mismo con la misma semilla. No necesita internet ni archivos de fuera.
 *
 * Mundo: 100 unidades de ancho; el alto sale de la pantalla (`alto`). Todo se mide en esas unidades, así el juego es igual de
 * grande y de difícil en cualquier teléfono.
 *
 * Autor: José David Pérez Miguel
 */

export const MUNDO_ANCHO = 100;
/** Ancho de lo que atrapa Boti (su bolsa), en unidades. */
export const BOTI_W = 22;
/** Tamaño con el que se dibuja Boti (un cuadrado), en unidades. */
export const BOTI_TAM = 34;
/** Radio de cada cosa que cae. */
export const COSA_R = 6.5;
/** Cuánto sube la línea de atrapar desde el piso: lo que cruza esta línea y está sobre Boti, se atrapa. */
export const LINEA_ARRIBA = 27;
export const VIDAS_MAX = 3;
/** Cada cuántas cosas atrapadas se sube de nivel. */
export const POR_NIVEL = 12;
/** Cada cuántas seguidas sube el multiplicador (x1 a x5). */
export const POR_MULTIPLICADOR = 5;
export const MULTIPLICADOR_MAX = 5;
/** Cuántas cosas ricas seguidas se pueden dejar caer antes de perder un corazón. */
export const FALLOS_PARA_PERDER_VIDA = 4;
/** Cuánto dura el modo dulce de la estrella dorada (segundos). */
export const DULCE_SEG = 7;

export const BUENAS = ['tomate', 'quesillo', 'tortilla', 'pan', 'limon', 'huevo', 'mango', 'aguacate'] as const;
export type CosaBuena = (typeof BUENAS)[number];
export type TipoCosa = CosaBuena | 'nube' | 'estrella' | 'corazon';

export interface Cosa {
  id: number;
  tipo: TipoCosa;
  x: number;
  y: number;
  /** Unidades por segundo (hacia abajo). */
  vy: number;
  giro: number;
  vgiro: number;
  /** Ya se resolvió (se atrapó o se dejó caer): ya no cuenta. */
  perdida: boolean;
  /** Se atrapó: desaparece. Las que solo se dejaron caer siguen su camino hacia abajo. */
  atrapada: boolean;
}

export interface Efecto {
  id: number;
  tipo: 'puntos' | 'chispas' | 'texto';
  x: number;
  y: number;
  texto: string;
  /** Segundos que lleva en pantalla. */
  edad: number;
  /** Segundos que dura. */
  dura: number;
}

export type Evento =
  | { tipo: 'atrapa'; cosa: CosaBuena; racha: number; puntos: number; multiplicador: number; subeMultiplicador: boolean }
  | { tipo: 'dorada' }
  | { tipo: 'vida' }
  | { tipo: 'golpe' }
  | { tipo: 'falla'; rachaPerdida: number }
  | { tipo: 'regalo-perdido' }
  | { tipo: 'nivel'; nivel: number }
  | { tipo: 'fin' };

export interface Partida {
  alto: number;
  /** Dónde está Boti (centro) y hacia dónde va. */
  x: number;
  objetivo: number;
  cosas: Cosa[];
  efectos: Efecto[];
  puntos: number;
  vidas: number;
  racha: number;
  mejorRacha: number;
  atrapadas: number;
  falladas: number;
  fallosSeguidos: number;
  nivel: number;
  tiempo: number;
  /** Segundos que faltan para que caiga la siguiente cosa. */
  espera: number;
  /** Hasta qué segundo dura el modo dulce. */
  dulceHasta: number;
  aparecidas: number;
  terminada: boolean;
  semilla: number;
  siguienteId: number;
}

/** Generador de números al azar con semilla (mulberry32): la misma semilla da siempre la misma partida. */
function azar(p: Partida): number {
  p.semilla = (p.semilla + 0x6d2b79f5) | 0;
  let t = p.semilla;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const limitar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export const nivelDe = (atrapadas: number): number => 1 + Math.floor(Math.max(0, atrapadas) / POR_NIVEL);
export const multiplicadorDe = (racha: number): number => Math.min(MULTIPLICADOR_MAX, 1 + Math.floor(Math.max(0, racha) / POR_MULTIPLICADOR));
/** Dónde está la línea de atrapar (la parte de arriba de Boti). */
export const lineaDe = (alto: number): number => alto - LINEA_ARRIBA;
/** Cuánto tarda una cosa en caer de arriba a abajo en este nivel (segundos). */
export const segundosDeCaida = (nivel: number): number => Math.max(1.5, 3.4 - 0.18 * (nivel - 1));
/** Cada cuántos segundos cae una cosa en este nivel. */
export const segundosEntreCosas = (nivel: number): number => Math.max(0.42, 1.0 - 0.06 * (nivel - 1));
/** Qué tantas de las cosas son nubes en este nivel (de 0 a 1). */
export const proporcionDeNubes = (nivel: number): number => Math.min(0.3, 0.1 + 0.02 * (nivel - 1));

export function crearPartida(opciones: { alto: number; semilla?: number }): Partida {
  const alto = Math.max(80, opciones.alto);
  return {
    alto,
    x: MUNDO_ANCHO / 2,
    objetivo: MUNDO_ANCHO / 2,
    cosas: [],
    efectos: [],
    puntos: 0,
    vidas: VIDAS_MAX,
    racha: 0,
    mejorRacha: 0,
    atrapadas: 0,
    falladas: 0,
    fallosSeguidos: 0,
    nivel: 1,
    tiempo: 0,
    espera: 0.7,
    dulceHasta: 0,
    aparecidas: 0,
    terminada: false,
    semilla: (opciones.semilla ?? 20261212) | 0,
    siguienteId: 1,
  };
}

/** Hacia dónde quiere ir Boti (en unidades del mundo). Se mueve suave, no salta. */
export function moverA(p: Partida, x: number): void {
  p.objetivo = limitar(x, BOTI_W / 2, MUNDO_ANCHO - BOTI_W / 2);
}

export const estaEnModoDulce = (p: Partida): boolean => p.tiempo < p.dulceHasta;

function aparecer(p: Partida): void {
  const n = p.aparecidas;
  p.aparecidas += 1;
  let tipo: TipoCosa;
  const r = azar(p);
  const sinHabilitar = n < 3; // las primeras tres siempre son ricas: se aprende jugando
  if (!sinHabilitar && r < proporcionDeNubes(p.nivel)) tipo = 'nube';
  else if (!sinHabilitar && p.nivel >= 2 && azar(p) < 0.035 && !p.cosas.some((c) => c.tipo === 'estrella')) tipo = 'estrella';
  else if (!sinHabilitar && p.nivel >= 2 && p.vidas < VIDAS_MAX && azar(p) < 0.05 && !p.cosas.some((c) => c.tipo === 'corazon')) tipo = 'corazon';
  else tipo = BUENAS[Math.floor(azar(p) * BUENAS.length)];
  const margen = COSA_R + 2;
  const x = margen + azar(p) * (MUNDO_ANCHO - margen * 2);
  const vy = (p.alto / segundosDeCaida(p.nivel)) * (0.9 + azar(p) * 0.22);
  const vgiro = (azar(p) - 0.5) * 70;
  p.cosas.push({ id: p.siguienteId++, tipo, x, y: -COSA_R * 1.5, vy, giro: (azar(p) - 0.5) * 30, vgiro, perdida: false, atrapada: false });
}

function efecto(p: Partida, tipo: Efecto['tipo'], x: number, y: number, texto: string, dura: number): void {
  p.efectos.push({ id: p.siguienteId++, tipo, x, y, texto, edad: 0, dura });
  if (p.efectos.length > 16) p.efectos.splice(0, p.efectos.length - 16);
}

function perderVida(p: Partida, eventos: Evento[]): void {
  p.vidas -= 1;
  p.racha = 0;
  p.fallosSeguidos = 0;
  if (p.vidas <= 0) {
    p.vidas = 0;
    p.terminada = true;
    eventos.push({ tipo: 'fin' });
  }
}

function atrapar(p: Partida, c: Cosa, eventos: Evento[]): void {
  c.perdida = true;
  c.atrapada = true;
  const dulce = estaEnModoDulce(p);
  const y = lineaDe(p.alto);
  switch (c.tipo) {
    case 'nube':
      eventos.push({ tipo: 'golpe' });
      efecto(p, 'texto', p.x, y - 10, '¡Ay!', 0.9);
      perderVida(p, eventos);
      return;
    case 'estrella': {
      p.puntos += 50;
      p.dulceHasta = p.tiempo + DULCE_SEG;
      p.fallosSeguidos = 0;
      eventos.push({ tipo: 'dorada' });
      efecto(p, 'puntos', p.x, y - 10, '+50', 1);
      efecto(p, 'texto', p.x, y - 22, '¡Modo dulce!', 1.4);
      efecto(p, 'chispas', c.x, c.y, '', 0.7);
      return;
    }
    case 'corazon': {
      const ganaVida = p.vidas < VIDAS_MAX;
      if (ganaVida) p.vidas += 1;
      p.puntos += 25;
      eventos.push({ tipo: 'vida' });
      efecto(p, 'puntos', p.x, y - 10, '+25', 1);
      efecto(p, 'chispas', c.x, c.y, '', 0.7);
      return;
    }
    default: {
      p.racha += 1;
      p.mejorRacha = Math.max(p.mejorRacha, p.racha);
      p.atrapadas += 1;
      p.fallosSeguidos = 0;
      const mult = multiplicadorDe(p.racha);
      const ganados = 10 * mult * (dulce ? 2 : 1);
      p.puntos += ganados;
      eventos.push({ tipo: 'atrapa', cosa: c.tipo, racha: p.racha, puntos: ganados, multiplicador: mult, subeMultiplicador: p.racha % POR_MULTIPLICADOR === 0 && p.racha <= POR_MULTIPLICADOR * (MULTIPLICADOR_MAX - 1) });
      efecto(p, 'puntos', c.x, y - 8, `+${ganados}`, 0.8);
      efecto(p, 'chispas', c.x, y - 4, '', 0.55);
      const nivel = nivelDe(p.atrapadas);
      if (nivel > p.nivel) {
        p.nivel = nivel;
        eventos.push({ tipo: 'nivel', nivel });
        efecto(p, 'texto', MUNDO_ANCHO / 2, p.alto * 0.32, `Nivel ${nivel}`, 1.6);
      }
    }
  }
}

/** Una cosa buena pasó de largo: se rompe la racha, y si fueron varias seguidas, Boti pierde un corazón. */
function dejarCaer(p: Partida, c: Cosa, eventos: Evento[]): void {
  c.perdida = true;
  if (c.tipo === 'nube') return;
  if (c.tipo === 'estrella' || c.tipo === 'corazon') {
    eventos.push({ tipo: 'regalo-perdido' });
    return;
  }
  p.falladas += 1;
  p.fallosSeguidos += 1;
  if (p.racha > 0) eventos.push({ tipo: 'falla', rachaPerdida: p.racha });
  p.racha = 0;
  if (p.fallosSeguidos >= FALLOS_PARA_PERDER_VIDA) perderVida(p, eventos);
}

/**
 * Avanza el juego «dt» segundos (como mucho 0.05: si la pantalla se traba, no se salta nada de golpe).
 * Cambia la partida en su lugar y devuelve lo que pasó, para que la pantalla haga sonar y mover a Boti.
 */
export function avanzar(p: Partida, dt: number): Evento[] {
  const eventos: Evento[] = [];
  if (p.terminada) return eventos;
  const paso = limitar(dt, 0, 0.05);
  if (paso === 0) return eventos;
  p.tiempo += paso;
  p.x += (p.objetivo - p.x) * Math.min(1, paso * 16);

  p.espera -= paso;
  if (p.espera <= 0) {
    aparecer(p);
    // En los niveles altos, a veces caen dos casi juntas.
    if (p.nivel >= 5 && azar(p) < 0.15) aparecer(p);
    p.espera += segundosEntreCosas(p.nivel) * (0.75 + azar(p) * 0.5);
  }

  const lento = estaEnModoDulce(p) ? 0.75 : 1;
  const linea = lineaDe(p.alto);
  for (const c of p.cosas) {
    const antes = c.y;
    c.y += c.vy * lento * paso;
    c.giro += c.vgiro * paso;
    if (!c.perdida && antes < linea && c.y >= linea) {
      if (Math.abs(c.x - p.x) <= BOTI_W / 2 + COSA_R * 0.55) atrapar(p, c, eventos);
      else dejarCaer(p, c, eventos);
      if (p.terminada) break;
    }
  }
  // Una cosa atrapada desaparece; las que se dejaron caer siguen su camino hacia abajo hasta salir de la pantalla.
  p.cosas = p.cosas.filter((c) => !c.atrapada && c.y < p.alto + COSA_R * 3);
  for (const e of p.efectos) e.edad += paso;
  p.efectos = p.efectos.filter((e) => e.edad < e.dura);
  return eventos;
}

/* ───────── los rangos: lo que se gana con el récord ───────── */

export interface Rango {
  nombre: string;
  /** Récord mínimo para tenerlo. */
  desde: number;
  /** La pose de Boti con este rango (cada una trae un objeto distinto: gorro, sombrero, gorrito de fiesta, megáfono). */
  pose: 'saludo' | 'cocina' | 'palma' | 'fiesta' | 'megafono';
}

export const RANGOS: readonly Rango[] = [
  { nombre: 'Bolsita nueva', desde: 0, pose: 'saludo' },
  { nombre: 'Mandadero', desde: 300, pose: 'cocina' },
  { nombre: 'Marchante', desde: 800, pose: 'palma' },
  { nombre: 'Casero de oro', desde: 1600, pose: 'fiesta' },
  { nombre: 'Rey del mercado', desde: 3000, pose: 'megafono' },
];

/** El rango que le toca a un récord. */
export function rangoDe(record: number): Rango {
  let r = RANGOS[0];
  for (const x of RANGOS) if (record >= x.desde) r = x;
  return r;
}

/** El siguiente rango por ganar (o `null` si ya tiene el más alto). */
export function siguienteRango(record: number): Rango | null {
  return RANGOS.find((x) => x.desde > record) ?? null;
}

/** Qué tanto lleva hacia el siguiente rango, de 0 a 1 (1 si ya tiene el más alto). */
export function avanceDeRango(record: number): number {
  const sig = siguienteRango(record);
  if (!sig) return 1;
  const ahora = rangoDe(record);
  return limitar((record - ahora.desde) / (sig.desde - ahora.desde), 0, 1);
}

/* ───────── lo que se guarda en el teléfono ───────── */

export interface Estadistica {
  record: number;
  partidas: number;
  atrapadas: number;
  mejorRacha: number;
}

export const ESTADISTICA_VACIA: Estadistica = { record: 0, partidas: 0, atrapadas: 0, mejorRacha: 0 };

const entero = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(Math.floor(v), 1_000_000_000) : 0);

/** Lee lo guardado; si está dañado o falta, empieza de cero (nunca falla). */
export function leerEstadistica(texto: string | null | undefined): Estadistica {
  if (!texto) return ESTADISTICA_VACIA;
  try {
    const v = JSON.parse(texto) as Partial<Record<keyof Estadistica, unknown>>;
    return { record: entero(v.record), partidas: entero(v.partidas), atrapadas: entero(v.atrapadas), mejorRacha: entero(v.mejorRacha) };
  } catch {
    return ESTADISTICA_VACIA;
  }
}

export interface ResultadoDePartida {
  estadistica: Estadistica;
  nuevoRecord: boolean;
  /** El rango nuevo si con esta partida se subió de rango. */
  rangoNuevo: Rango | null;
}

/** Suma una partida terminada a lo guardado. */
export function registrarPartida(antes: Estadistica, p: Pick<Partida, 'puntos' | 'atrapadas' | 'mejorRacha'>): ResultadoDePartida {
  const record = Math.max(antes.record, entero(p.puntos));
  const nuevoRecord = entero(p.puntos) > antes.record;
  const rangoAntes = rangoDe(antes.record);
  const rangoAhora = rangoDe(record);
  return {
    estadistica: {
      record,
      partidas: antes.partidas + 1,
      atrapadas: antes.atrapadas + entero(p.atrapadas),
      mejorRacha: Math.max(antes.mejorRacha, entero(p.mejorRacha)),
    },
    nuevoRecord,
    rangoNuevo: rangoAhora.desde > rangoAntes.desde ? rangoAhora : null,
  };
}
