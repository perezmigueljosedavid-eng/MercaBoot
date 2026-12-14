import { crearQR, trazoSvg } from './qr';
import { enlaceDeNegocio, escaparHtml } from './enlaces';

/**
 * El cartel de «Comparte tu negocio»: una hoja tamaño carta (612 × 792) para imprimir y pegar en la puerta o el mostrador.
 * Lleva el nombre del negocio, un QR grande, a Boti saludando y tres pasos para los clientes. NADA de lo que ve el comerciante
 * (botones, explicaciones, la dirección larga) sale en el cartel: solo lo que le sirve a quien lo lee.
 *
 * Está dibujado como UN solo SVG con medidas fijas, así sale igual en el teléfono, en el navegador y en la impresora, y la
 * misma imagen sirve para la vista previa de la pantalla (`SvgXml`) y para el HTML que se imprime. Hay dos versiones:
 * a color y en blanco y negro (solo negro, blanco y grises, para impresoras sin color; usa poca tinta).
 * Autor: José David Pérez Miguel
 */

export type ModoCartel = 'color' | 'bn';

export const MODOS_CARTEL: readonly { id: ModoCartel; label: string }[] = [
  { id: 'color', label: 'A color' },
  { id: 'bn', label: 'Blanco y negro' },
];

export interface DatosCartel {
  id: string;
  nombre: string;
  giro?: string;
}

/** Medidas de la hoja (puntos, tamaño carta). */
export const ANCHO_CARTEL = 612;
export const ALTO_CARTEL = 792;

interface Paleta {
  /** Texto principal y trazos oscuros. */
  tinta: string;
  /** Color de marca: marco, banda, números, botón. */
  marca: string;
  marcaOscura: string;
  /** Adorno cálido: puntadas del marco, rayitas, estrellas, franja de Boti. */
  adorno: string;
  /** Texto de apoyo. */
  suave: string;
  /** Relleno de la banda del nombre y color del texto sobre ella. */
  banda: string;
  textoBanda: string;
  /** Línea del borde de la banda (en blanco y negro se marca para que no se pierda). */
  bordeBanda: string | null;
  /** Fondo claro de las pastillas y del giro. */
  tenue: string;
  /** Lo de Boti. */
  boti: { trazo: string; cuerpo: string; brillo: string; hilo: string; mejilla: string; mejillaCentro: string };
}

const PALETAS: Record<ModoCartel, Paleta> = {
  color: {
    tinta: '#14301F',
    marca: '#1F7A4D',
    marcaOscura: '#15573A',
    adorno: '#F2B33D',
    suave: '#5B635E',
    banda: '#1F7A4D',
    textoBanda: '#FFFFFF',
    bordeBanda: null,
    tenue: '#E4EFE8',
    boti: { trazo: '#14532D', cuerpo: '#2E9B63', brillo: '#7FD6A5', hilo: '#FFF3D6', mejilla: '#F9A98A', mejillaCentro: '#FBC4A8' },
  },
  bn: {
    tinta: '#111111',
    marca: '#111111',
    marcaOscura: '#111111',
    adorno: '#8C8C8C',
    suave: '#4A4A4A',
    banda: '#E6E6E6',
    textoBanda: '#111111',
    bordeBanda: '#111111',
    tenue: '#EFEFEF',
    boti: { trazo: '#111111', cuerpo: '#FFFFFF', brillo: '#9A9A9A', hilo: '#FFFFFF', mejilla: '#CFCFCF', mejillaCentro: '#E2E2E2' },
  },
};

const FUENTE = "Helvetica Neue, Helvetica, Arial, sans-serif";

/* ───────── medir y partir texto (sin pantalla ni tipografía a la mano) ───────── */

/** Ancho de cada letra de Helvetica Negrita, en «em» (la tabla de Adobe). Lo que no está aquí se calcula como minúscula. */
const NEGRITA: Record<string, number> = {
  ' ': 0.278, a: 0.556, b: 0.611, c: 0.556, d: 0.611, e: 0.556, f: 0.333, g: 0.611, h: 0.611, i: 0.278, j: 0.278, k: 0.556, l: 0.278,
  m: 0.889, n: 0.611, o: 0.611, p: 0.611, q: 0.611, r: 0.389, s: 0.556, t: 0.333, u: 0.611, v: 0.556, w: 0.778, x: 0.556, y: 0.556, z: 0.5,
  A: 0.722, B: 0.722, C: 0.722, D: 0.722, E: 0.667, F: 0.611, G: 0.778, H: 0.722, I: 0.278, J: 0.556, K: 0.722, L: 0.611, M: 0.833,
  N: 0.722, O: 0.778, P: 0.667, Q: 0.778, R: 0.722, S: 0.667, T: 0.611, U: 0.722, V: 0.667, W: 0.944, X: 0.667, Y: 0.667, Z: 0.611,
  '0': 0.556, '1': 0.556, '2': 0.556, '3': 0.556, '4': 0.556, '5': 0.556, '6': 0.556, '7': 0.556, '8': 0.556, '9': 0.556,
  '.': 0.278, ',': 0.278, ':': 0.333, ';': 0.333, '!': 0.333, '?': 0.611, '-': 0.333, '\'': 0.238, '"': 0.474, '(': 0.333, ')': 0.333,
  '&': 0.722, '@': 0.975, '%': 0.889, '+': 0.584, '/': 0.278, '#': 0.556, '$': 0.556, '¡': 0.333, '¿': 0.611,
};

/** Ancho aproximado de un texto en negrita, en puntos. Un poco de más a propósito (mejor que sobre a que se salga). */
export function anchoDeTexto(texto: string, tam: number): number {
  let em = 0;
  for (const c of texto) {
    const base = c.normalize('NFD')[0] ?? c;
    const w = NEGRITA[base];
    if (w !== undefined) em += w;
    else if (c.codePointAt(0)! > 0x2000) em += 1.05; // emoji y otras escrituras: ocupan más
    else em += 0.62;
  }
  return em * tam * 1.04;
}

/** Parte una palabra larguísima en pedazos que quepan en `ancho` (último recurso). */
function trozos(palabra: string, ancho: number, tam: number): string[] {
  const salida: string[] = [];
  let actual = '';
  for (const c of Array.from(palabra)) {
    if (actual && anchoDeTexto(actual + c, tam) > ancho) {
      salida.push(actual);
      actual = c;
    } else actual += c;
  }
  if (actual) salida.push(actual);
  return salida;
}

/**
 * Parte un texto en renglones que quepan en `ancho`. Si una palabra sola no cabe devuelve `null`, a menos que se pida
 * `partirPalabras`: entonces esa palabra se corta en pedazos.
 */
function partir(palabras: string[], ancho: number, tam: number, partirPalabras = false): string[] | null {
  const lineas: string[] = [];
  let actual = '';
  for (const p of palabras) {
    if (anchoDeTexto(p, tam) > ancho) {
      if (!partirPalabras) return null;
      if (actual) lineas.push(actual);
      const pedazos = trozos(p, ancho, tam);
      lineas.push(...pedazos.slice(0, -1));
      actual = pedazos[pedazos.length - 1] ?? '';
      continue;
    }
    const prueba = actual ? `${actual} ${p}` : p;
    if (actual && anchoDeTexto(prueba, tam) > ancho) {
      lineas.push(actual);
      actual = p;
    } else actual = prueba;
  }
  if (actual) lineas.push(actual);
  return lineas;
}

/**
 * El nombre del negocio, lo más grande que quepa y con los menos renglones posibles: primero un renglón (de 56 a 38 puntos), luego
 * dos (de 52 a 34) y, si es larguísimo, tres (de 34 a `tamMin`). Los renglones se reparten parejo (no uno largo y otro de una
 * palabra). Si ni así cabe, se achica lo que haga falta y, de último, se corta con «…».
 */
export function ajustarNombre(texto: string, ancho: number, tamMin = 28): { lineas: string[]; tam: number } {
  const limpio = texto.replace(/\s+/g, ' ').trim() || 'Mi negocio';
  const palabras = limpio.split(' ');
  const intentos: { renglones: number; desde: number; hasta: number }[] = [
    { renglones: 1, desde: 56, hasta: 38 },
    { renglones: 2, desde: 52, hasta: 34 },
    { renglones: 3, desde: 34, hasta: tamMin },
  ];
  for (const { renglones, desde, hasta } of intentos) {
    for (let tam = desde; tam >= hasta; tam -= 2) {
      const base = partir(palabras, ancho, tam);
      if (!base || base.length > renglones) continue;
      // repartir parejo: el ancho más chico con el que sigue saliendo el mismo número de renglones
      let bajo = 0;
      let alto = ancho;
      let mejor = base;
      for (let i = 0; i < 14; i++) {
        const medio = (bajo + alto) / 2;
        const prueba = partir(palabras, medio, tam);
        if (prueba && prueba.length <= base.length) {
          mejor = prueba;
          alto = medio;
        } else bajo = medio;
      }
      return { lineas: mejor, tam };
    }
  }
  // No cupo con renglones enteros: se achica lo que haga falta para que quepa la palabra más larga (hasta 20 puntos)...
  const mayor = Math.max(...palabras.map((w) => anchoDeTexto(w, 1)));
  const tamAjustado = Math.floor(ancho / mayor);
  if (tamAjustado >= 20) {
    const tam = Math.min(tamMin, tamAjustado);
    const lineas = partir(palabras, ancho, tam);
    if (lineas && lineas.length <= 3) return { lineas, tam };
  }
  // ...y si es una palabra larguísima, se corta en pedazos y, si aun así sobra, se termina con «…»
  const letras = Array.from(limpio);
  let corte = letras.length;
  let lineas = partir(palabras, ancho, tamMin, true) ?? [limpio];
  while (lineas.length > 3 && corte > 1) {
    corte--;
    lineas = partir((letras.slice(0, corte).join('').trimEnd() + '…').split(' '), ancho, tamMin, true) ?? [limpio];
  }
  return { lineas: lineas.slice(0, 3), tam: tamMin };
}

/** Un texto de una sola línea que no se pase de `ancho`: se corta con «…». */
export function recortarLinea(texto: string, ancho: number, tam: number): string {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  if (anchoDeTexto(limpio, tam) <= ancho) return limpio;
  const letras = Array.from(limpio);
  let n = letras.length;
  while (n > 1 && anchoDeTexto(letras.slice(0, n).join('').trimEnd() + '…', tam) > ancho) n--;
  return letras.slice(0, n).join('').trimEnd() + '…';
}

/* ───────── dibujos ───────── */

const num = (n: number) => String(Math.round(n * 100) / 100);

/** Boti con los brazos arriba y la sonrisa grande (la emoción «alegre» de la app), en el cuadro (x, y) de lado `lado`. */
function botiAlegre(x: number, y: number, lado: number, p: Paleta['boti'], tinta: string, ambar: string): string {
  const k = lado / 160;
  return `<g transform="translate(${num(x)} ${num(y)}) scale(${num(k)}) translate(20 24)">
  <defs><clipPath id="cartel-boti-recorte"><rect x="20" y="36" width="80" height="76" rx="24"/></clipPath></defs>
  <path d="M38 42 C38 12 58 12 58 42" fill="none" stroke="${p.trazo}" stroke-width="8" stroke-linecap="round"/>
  <path d="M62 42 C62 12 82 12 82 42" fill="none" stroke="${p.trazo}" stroke-width="8" stroke-linecap="round"/>
  <path d="M42 38 C42 20 50 17 54 22" fill="none" stroke="${p.brillo}" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>
  <path d="M66 38 C66 20 74 17 78 22" fill="none" stroke="${p.brillo}" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>
  <ellipse cx="44" cy="114" rx="11" ry="6" fill="${p.trazo}"/>
  <ellipse cx="76" cy="114" rx="11" ry="6" fill="${p.trazo}"/>
  <rect x="20" y="36" width="80" height="76" rx="24" fill="${p.cuerpo}"/>
  <g clip-path="url(#cartel-boti-recorte)">
    <rect x="20" y="86" width="80" height="14" fill="${ambar}"/>
    <path d="M20 88.2 H100 M20 97.8 H100" fill="none" stroke="${p.hilo}" stroke-width="1.3" stroke-dasharray="3 2.6" stroke-linecap="round" opacity="0.9"/>
  </g>
  <rect x="20" y="36" width="80" height="76" rx="24" fill="none" stroke="${p.trazo}" stroke-width="4"/>
  <circle cx="35" cy="78" r="7" fill="${p.mejilla}" opacity="0.75"/>
  <circle cx="85" cy="78" r="7" fill="${p.mejilla}" opacity="0.75"/>
  <circle cx="35" cy="78" r="4" fill="${p.mejillaCentro}" opacity="0.8"/>
  <circle cx="85" cy="78" r="4" fill="${p.mejillaCentro}" opacity="0.8"/>
  <path d="M20 66 L6 50" fill="none" stroke="${p.trazo}" stroke-width="7" stroke-linecap="round"/>
  <path d="M100 66 L114 50" fill="none" stroke="${p.trazo}" stroke-width="7" stroke-linecap="round"/>
  <path d="M41 68 Q46 60 51 68 M69 68 Q74 60 79 68" fill="none" stroke="${tinta}" stroke-width="3.5" stroke-linecap="round"/>
  <path d="M50 75 Q60 88 70 75 Z" fill="${tinta}"/>
</g>`;
}

/** Estrellita de cuatro puntas centrada en (x, y). */
function estrella(x: number, y: number, r: number, color: string): string {
  const c = r * 0.28;
  return `<path d="M${num(x)} ${num(y - r)} Q${num(x + c)} ${num(y - c)} ${num(x + r)} ${num(y)} Q${num(x + c)} ${num(y + c)} ${num(x)} ${num(y + r)} Q${num(x - c)} ${num(y + c)} ${num(x - r)} ${num(y)} Q${num(x - c)} ${num(y - c)} ${num(x)} ${num(y - r)} Z" fill="${color}"/>`;
}

/** Globo de texto de 190 × 48 con la colita hacia abajo (a 120 del borde izquierdo), con su esquina de arriba en (x, y). */
function globo(x: number, y: number, trazo: string): string {
  const d = `M${num(x + 20)} ${num(y)} H${num(x + 170)} Q${num(x + 190)} ${num(y)} ${num(x + 190)} ${num(y + 20)} V${num(y + 28)} Q${num(x + 190)} ${num(y + 48)} ${num(x + 170)} ${num(y + 48)} H${num(x + 126)} L${num(x + 120)} ${num(y + 66)} L${num(x + 106)} ${num(y + 48)} H${num(x + 20)} Q${num(x)} ${num(y + 48)} ${num(x)} ${num(y + 28)} V${num(y + 20)} Q${num(x)} ${num(y)} ${num(x + 20)} ${num(y)} Z`;
  return `<path d="${d}" fill="#FFFFFF" stroke="${trazo}" stroke-width="3.5" stroke-linejoin="round"/>`;
}

/**
 * El texto de la vista previa en pantalla. `SvgXml` (react-native-svg) NO entiende «&quot;», «&amp;» ni «&#39;»: los dibuja tal
 * cual («Abarrotes &quot;David&quot;»). Por eso ahí el texto va en crudo; solo se cambian «<» y «>» por «‹» y «›» para que nadie
 * pueda meter etiquetas en el dibujo.
 */
export function textoSvgCrudo(t: string): string {
  return t.replace(/</g, '‹').replace(/>/g, '›');
}

/** Un texto centrado. `esc` decide cómo se escribe el texto dentro del SVG (con entidades para el HTML/PDF, en crudo para la pantalla). */
function textoBase(
  x: number,
  y: number,
  t: string,
  tam: number,
  color: string,
  opciones: { peso?: number; espacio?: number; opacidad?: number } = {},
  esc: (t: string) => string = escaparHtml,
): string {
  const { peso = 700, espacio, opacidad } = opciones;
  const extra = `${espacio ? ` letter-spacing="${espacio}"` : ''}${opacidad !== undefined ? ` opacity="${opacidad}"` : ''}`;
  return `<text x="${num(x)}" y="${num(y)}" font-family="${FUENTE}" font-size="${num(tam)}" font-weight="${peso}" fill="${color}" text-anchor="middle"${extra}>${esc(t)}</text>`;
}

/* ───────── el cartel ───────── */

/**
 * El cartel como imagen SVG (612 × 792). Todo lo que escribió el comerciante se escapa para que no pueda meter código.
 * `paraPantalla`: sin título ni etiquetas de accesibilidad en la imagen (la vista previa de la app los pone en su propio contenedor).
 * `sinEntidades`: solo para la vista previa dibujada con `SvgXml`, que no decodifica «&quot;» y compañía (ver `textoSvgCrudo`).
 */
export function cartelSvg(n: DatosCartel, modo: ModoCartel = 'color', opciones: { paraPantalla?: boolean; sinEntidades?: boolean } = {}): string {
  const esc = opciones.sinEntidades ? textoSvgCrudo : escaparHtml;
  const texto = (x: number, y: number, t: string, tam: number, color: string, o: { peso?: number; espacio?: number; opacidad?: number } = {}) =>
    textoBase(x, y, t, tam, color, o, esc);
  const p = PALETAS[modo];
  const W = ANCHO_CARTEL;
  const H = ALTO_CARTEL;
  const cx = W / 2;
  const enlace = enlaceDeNegocio(n.id);
  const qr = trazoSvg(crearQR(enlace, 'M'), 4);

  // La banda de arriba: marca, nombre y giro. Crece según los renglones del nombre.
  const nombre = ajustarNombre(n.nombre, 500);
  const giro = n.giro?.trim() ? recortarLinea(n.giro, 360, 17) : '';
  const interlinea = 1.1;
  const altoNombre = nombre.lineas.length * nombre.tam * interlinea;
  const altoBloque = altoNombre + (giro ? 6 + 32 : 0);
  // Si el bloque es corto, se baja un poco para que no quede pegado arriba con un hueco abajo
  const topeNombre = 84 + Math.min(18, Math.max(0, (196 - (84 + altoBloque + 18)) / 2));
  const finNombre = topeNombre + altoNombre;
  const topeGiro = finNombre + 6;
  const finBloque = topeNombre + altoBloque;
  const bordeBanda = Math.max(196, finBloque + 18);
  const fondoBanda = bordeBanda + 17; // el centro de la curva baja 17 más que los lados

  const lineasNombre = nombre.lineas
    .map((l, i) => texto(cx, topeNombre + nombre.tam * (0.8 + interlinea * i), l, nombre.tam, p.textoBanda, { peso: 700 }))
    .join('\n  ');
  const anchoGiro = giro ? Math.max(90, anchoDeTexto(giro, 17) + 40) : 0;
  const pastillaGiro = giro
    ? `<rect x="${num(cx - anchoGiro / 2)}" y="${num(topeGiro)}" width="${num(anchoGiro)}" height="32" rx="16" fill="${modo === 'color' ? '#FFFFFF' : '#FFFFFF'}" ${modo === 'bn' ? `stroke="${p.tinta}" stroke-width="2"` : 'opacity="0.96"'}/>
  ${texto(cx, topeGiro + 22, giro, 17, modo === 'color' ? p.marcaOscura : p.tinta, { peso: 700 })}`
    : '';

  // Lo de abajo se acomoda al espacio que dejó la banda
  const yLema = fondoBanda + 50;
  const yFila = yLema + 62;
  // Con el diseño base (nombre de un renglón y giro) la fila empieza en 331 y el QR mide 246; si la banda crece, el QR se achica
  const extra = Math.max(0, yFila - 331);
  const lado = Math.max(190, 246 - extra);
  const xTarjeta = W - 52 - lado;
  const pieFila = yFila + lado;
  const yPastilla = pieFila + 18;
  const yPasos = yPastilla + 38 + 31;
  const botiLado = lado >= 236 ? 268 : lado + 8;
  // Boti y su globo van centrados en el espacio que deja el QR a la izquierda
  const centroBoti = (30 + xTarjeta - 14) / 2;
  const xBoti = centroBoti - botiLado / 2;
  const yBoti = pieFila - botiLado * 0.9 + 4; // las patitas de Boti quedan a la altura del borde de abajo del QR
  const yAsas = yBoti + botiLado * 0.225;
  const yGlobo = Math.max(yFila - 10, yAsas - 72);
  const xGlobo = centroBoti - 95;

  const margenQR = 12;
  const ladoQR = lado - margenQR * 2;
  const escalaQR = ladoQR / qr.lado;

  // Las cuatro esquinas del «visor» alrededor del QR
  const m = 12;
  const l = 30;
  const x0 = xTarjeta - m;
  const y0 = yFila - m;
  const x1 = xTarjeta + lado + m;
  const y1 = yFila + lado + m;
  const visor = `<path d="M${num(x0)} ${num(y0 + l)} V${num(y0)} H${num(x0 + l)} M${num(x1 - l)} ${num(y0)} H${num(x1)} V${num(y0 + l)} M${num(x1)} ${num(y1 - l)} V${num(y1)} H${num(x1 - l)} M${num(x0 + l)} ${num(y1)} H${num(x0)} V${num(y1 - l)}" fill="none" stroke="${p.adorno}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;

  const pasos = [
    { t: 'Abre la cámara', d: 'de tu celular' },
    { t: 'Apunta al código', d: 'de este cartel' },
    { t: '¡Listo!', d: 'Mira productos y precios' },
  ];
  const columnas = pasos
    .map((s, i) => {
      const x = 118 + i * 188;
      return `<circle cx="${x}" cy="${num(yPasos)}" r="18" fill="${p.marca}"/>
  ${texto(x, yPasos + 6.5, String(i + 1), 19, '#FFFFFF', { peso: 800 })}
  ${texto(x, yPasos + 42, s.t, 16, p.tinta, { peso: 800 })}
  ${texto(x, yPasos + 60, s.d, 13.5, p.suave, { peso: 500 })}`;
    })
    .join('\n  ');

  const ondaLema = (() => {
    const ancho = anchoDeTexto('Mira lo que hay hoy', 32);
    const ini = cx - ancho / 2;
    const y = yLema + 12;
    let d = `M${num(ini)} ${num(y)}`;
    const pasosOnda = Math.round(ancho / 22);
    const paso = ancho / pasosOnda;
    for (let i = 0; i < pasosOnda; i++) d += ` q${num(paso / 4)} -6 ${num(paso / 2)} 0 t${num(paso / 2)} 0`;
    return `<path d="${d}" fill="none" stroke="${p.adorno}" stroke-width="4" stroke-linecap="round"/>`;
  })();

  const etiqueta = `Cartel de ${escaparHtml(n.nombre.trim() || 'mi negocio')}`;
  const cabeza = opciones.paraPantalla ? '' : ` role="img" aria-label="${etiqueta}"`;
  const titulo = opciones.paraPantalla ? '' : `\n  <title>${etiqueta}</title>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"${cabeza}>${titulo}
  <rect width="${W}" height="${H}" fill="#FFFFFF"/>
  <path d="M14 48 A34 34 0 0 1 48 14 H564 A34 34 0 0 1 598 48 V${num(bordeBanda)} Q${cx} ${num(bordeBanda + 34)} 14 ${num(bordeBanda)} Z" fill="${p.banda}"/>
  ${p.bordeBanda ? `<path d="M14 ${num(bordeBanda)} Q${cx} ${num(bordeBanda + 34)} ${W - 14} ${num(bordeBanda)}" fill="none" stroke="${p.bordeBanda}" stroke-width="4"/>` : ''}
  <rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="34" fill="none" stroke="${p.marca}" stroke-width="6"/>
  <rect x="29" y="29" width="${W - 58}" height="${H - 58}" rx="21" fill="none" stroke="${p.adorno}" stroke-width="2" stroke-dasharray="7 6" stroke-linecap="round" opacity="${modo === 'color' ? 0.9 : 0.8}"/>
  ${texto(cx, 62, 'MERCABOOT', 15, p.textoBanda, { peso: 800, espacio: 6, opacidad: 0.92 })}
  ${estrella(cx - 92, 57, 6, p.adorno)}
  ${estrella(cx + 92, 57, 6, p.adorno)}
  ${lineasNombre}
  ${pastillaGiro}
  ${texto(cx, yLema, 'Mira lo que hay hoy', 32, modo === 'color' ? p.marca : p.tinta, { peso: 800 })}
  ${ondaLema}
  ${texto(cx, yLema + 40, 'Productos, precios, horario y cómo llegar', 16, p.suave, { peso: 500 })}
  ${visor}
  <rect x="${num(xTarjeta)}" y="${num(yFila)}" width="${num(lado)}" height="${num(lado)}" rx="20" fill="#FFFFFF" stroke="${p.marca}" stroke-width="5"/>
  <g transform="translate(${num(xTarjeta + margenQR)} ${num(yFila + margenQR)}) scale(${num(escalaQR)})" shape-rendering="crispEdges">
    <rect width="${qr.lado}" height="${qr.lado}" fill="#FFFFFF"/>
    <path d="${qr.d}" fill="#000000"/>
  </g>
  <rect x="${num(xTarjeta + lado / 2 - 112)}" y="${num(yPastilla)}" width="224" height="38" rx="19" fill="${p.marca}"/>
  ${texto(xTarjeta + lado / 2, yPastilla + 25.5, 'Apunta la cámara aquí', 17, '#FFFFFF', { peso: 800 })}
  ${estrella(xGlobo + 214, yGlobo + 22, 9, p.adorno)}
  ${estrella(xGlobo - 6, pieFila - 52, 6, p.adorno)}
  ${estrella(xTarjeta - 52, pieFila - 24, 7, p.adorno)}
  ${botiAlegre(xBoti, yBoti, botiLado, p.boti, p.tinta, p.adorno)}
  ${globo(xGlobo, yGlobo, modo === 'color' ? p.marca : p.tinta)}
  ${texto(xGlobo + 95, yGlobo + 32, '¡Escanéame!', 21, modo === 'color' ? p.marca : p.tinta, { peso: 800 })}
  ${columnas}
  ${texto(cx, H - 42, '¿Ya tienes la app? En tu perfil toca «Escanear QR de un negocio».', 12.5, p.suave, { peso: 500 })}
</svg>`;
}

/**
 * El cartel como página HTML lista para imprimir o guardar como PDF: una hoja carta, sin márgenes (así el navegador no le pone
 * fecha, título ni dirección arriba y abajo) y con los colores tal cual.
 */
export function cartelHtml(n: DatosCartel, modo: ModoCartel = 'color'): string {
  const nombre = escaparHtml(n.nombre.trim() || 'mi negocio');
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cartel de ${nombre}</title>
<style>
  @page { size: letter; margin: 0; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; box-sizing: border-box; }
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #fff; }
  svg { display: block; width: 100%; height: 100%; }
</style></head>
<body>${cartelSvg(n, modo, { paraPantalla: true })}</body></html>`;
}
