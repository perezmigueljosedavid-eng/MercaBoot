import { CATEGORIAS_PRODUCTO } from '../data/contenido';
import type { CategoriaProducto } from '../data/tipos';
import { PRECIO_MAXIMO, type CambioDeProducto } from './precios';
import { norm } from './texto';

/**
 * Importar y exportar productos con archivos CSV (lo que guardan Excel y Google Sheets).
 * Lee el archivo aunque venga con comas, punto y coma o tabuladores, con o sin encabezado, con acentos mal guardados
 * y con precios como «$1,250.50» o «12,5»; avisa de las filas que no sirven; y reparte lo leído entre productos nuevos
 * y productos que el comerciante ya tiene (para solo actualizar su precio o si hay).
 * No importa nada de react-native: se puede probar con node.
 * Autor: José David Pérez Miguel
 */

/** Cuántas filas se leen de un archivo como máximo (igual que el tope de productos de un negocio). */
export const MAX_FILAS = 1500;
/** Tamaño máximo de un archivo, en bytes: 1,500 productos caben de sobra en menos de 300 KB. */
export const MAX_BYTES = 2_000_000;
/** Marca que pone Excel al inicio de un archivo UTF-8 para saber que los acentos están bien. */
export const BOM = '﻿';
/** Cuántas columnas se miran como máximo al adivinar (una lista de productos no necesita más). */
const MAX_COLUMNAS = 30;

export type Campo = 'nombre' | 'precio' | 'unidad' | 'categoria' | 'hay';
const CAMPOS: Campo[] = ['nombre', 'precio', 'unidad', 'categoria', 'hay'];

/* ───────────────────────── 1. Del archivo al texto ───────────────────────── */

export type LecturaDeArchivo =
  | { ok: true; texto: string; codificacion: 'utf8' | 'utf16' | 'ansi' }
  | { ok: false; motivo: 'excel' | 'vacio' | 'binario' };

/** Windows-1252 (la «ANSI» de Excel en Windows) difiere de Latin-1 solo en estos lugares. */
const CP1252: Record<number, string> = {
  0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡', 0x88: 'ˆ', 0x89: '‰', 0x8a: 'Š', 0x8b: '‹', 0x8c: 'Œ',
  0x8e: 'Ž', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—', 0x98: '˜', 0x99: '™', 0x9a: 'š', 0x9b: '›',
  0x9c: 'œ', 0x9e: 'ž', 0x9f: 'Ÿ',
};

/** Junta trozos de caracteres sin crear un texto gigante de golpe. */
function unir(partes: number[]): string {
  const trozos: string[] = [];
  for (let i = 0; i < partes.length; i += 4096) trozos.push(String.fromCharCode(...partes.slice(i, i + 4096)));
  return trozos.join('');
}

/** UTF-8 estricto: devuelve `null` si los bytes no son UTF-8 válido (señal de que el archivo viene en «ANSI»). */
function utf8Estricto(b: Uint8Array, desde: number): string | null {
  const salida: number[] = [];
  let i = desde;
  while (i < b.length) {
    const a = b[i];
    if (a < 0x80) {
      salida.push(a);
      i += 1;
      continue;
    }
    let faltan: number;
    let cp: number;
    let minimo: number;
    if (a >= 0xc2 && a <= 0xdf) {
      faltan = 1;
      cp = a & 0x1f;
      minimo = 0x80;
    } else if (a >= 0xe0 && a <= 0xef) {
      faltan = 2;
      cp = a & 0x0f;
      minimo = 0x800;
    } else if (a >= 0xf0 && a <= 0xf4) {
      faltan = 3;
      cp = a & 0x07;
      minimo = 0x10000;
    } else return null;
    for (let k = 1; k <= faltan; k++) {
      const c = b[i + k];
      if (c === undefined || (c & 0xc0) !== 0x80) return null;
      cp = (cp << 6) | (c & 0x3f);
    }
    if (cp < minimo || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return null;
    if (cp >= 0x10000) {
      const v = cp - 0x10000;
      salida.push(0xd800 + (v >> 10), 0xdc00 + (v & 0x3ff));
    } else salida.push(cp);
    i += faltan + 1;
  }
  return unir(salida);
}

function utf16(b: Uint8Array, desde: number, littleEndian: boolean): string {
  const salida: number[] = [];
  for (let i = desde; i + 1 < b.length; i += 2) salida.push(littleEndian ? b[i] | (b[i + 1] << 8) : (b[i] << 8) | b[i + 1]);
  return unir(salida);
}

function ansi(b: Uint8Array): string {
  const salida: number[] = [];
  for (let i = 0; i < b.length; i++) {
    const x = b[i];
    const especial = x >= 0x80 && x <= 0x9f ? CP1252[x] : undefined;
    salida.push(especial ? especial.charCodeAt(0) : x);
  }
  return unir(salida);
}

/**
 * Los bytes de un archivo → texto. Entiende UTF-8 (con o sin marca), UTF-16 (el «Texto Unicode» de Excel) y «ANSI» de Windows.
 * Avisa si el archivo es un libro de Excel (.xlsx/.xls) en vez de un CSV, o si no es un texto.
 */
export function decodificarArchivo(b: Uint8Array): LecturaDeArchivo {
  if (b.length === 0) return { ok: false, motivo: 'vacio' };
  // .xlsx (zip: «PK») y .xls antiguo (OLE2)
  if ((b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) || (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0)) {
    return { ok: false, motivo: 'excel' };
  }
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) {
    const t = utf8Estricto(b, 3);
    return t === null ? { ok: true, texto: ansi(b.subarray(3)), codificacion: 'ansi' } : { ok: true, texto: t, codificacion: 'utf8' };
  }
  if (b[0] === 0xff && b[1] === 0xfe) return { ok: true, texto: utf16(b, 2, true), codificacion: 'utf16' };
  if (b[0] === 0xfe && b[1] === 0xff) return { ok: true, texto: utf16(b, 2, false), codificacion: 'utf16' };
  // Un texto normal casi no trae bytes en cero; muchos = imagen, PDF, etc.
  let ceros = 0;
  const revisados = Math.min(b.length, 4000);
  for (let i = 0; i < revisados; i++) if (b[i] === 0) ceros += 1;
  if (ceros > revisados * 0.05) return { ok: false, motivo: 'binario' };
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return { ok: false, motivo: 'binario' }; // %PDF
  const t = utf8Estricto(b, 0);
  return t === null ? { ok: true, texto: ansi(b), codificacion: 'ansi' } : { ok: true, texto: t, codificacion: 'utf8' };
}

/* ───────────────────────── 2. Del texto a las celdas ───────────────────────── */

interface Registro {
  /** Número de línea del archivo en la que empieza (la primera es la 1). */
  linea: number;
  celdas: string[];
}

/**
 * Parte el texto en filas y celdas (reglas de CSV: comillas, «""» para una comilla, saltos de línea dentro de comillas).
 * Con `sep` nulo cada línea es una sola celda. Se detiene cuando ya leyó `maximo` filas con datos.
 */
function tokenizar(texto: string, sep: string | null, maximo = Infinity): Registro[] {
  const res: Registro[] = [];
  let conDatos = 0;
  let celdas: string[] = [];
  let celda = '';
  let enComillas = false;
  let linea = 1;
  let lineaDeInicio = 1;
  const cerrarCelda = () => {
    celdas.push(celda);
    celda = '';
  };
  const cerrarRegistro = () => {
    cerrarCelda();
    res.push({ linea: lineaDeInicio, celdas });
    if (celdas.some((c) => c.trim() !== '')) conDatos += 1;
    celdas = [];
  };
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (enComillas) {
      if (ch === '"') {
        if (texto[i + 1] === '"') {
          celda += '"';
          i += 1;
        } else enComillas = false;
      } else {
        if (ch === '\n') linea += 1;
        celda += ch;
      }
      continue;
    }
    if (ch === '"' && celda.trim() === '') {
      enComillas = true;
      celda = '';
      continue;
    }
    if (sep !== null && ch === sep) {
      cerrarCelda();
      continue;
    }
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texto[i + 1] === '\n') i += 1;
      linea += 1;
      cerrarRegistro();
      lineaDeInicio = linea;
      if (conDatos >= maximo) return res;
      continue;
    }
    celda += ch;
  }
  if (celda !== '' || celdas.length > 0) cerrarRegistro();
  return res;
}

const vacio = (r: Registro) => r.celdas.every((c) => c.trim() === '');

/**
 * ¿Con qué se separan las columnas? Se prueba tabulador, punto y coma y coma sobre las primeras líneas y gana el que
 * parte casi todas las líneas en 2 columnas o más (y en más columnas si hay empate). Si ninguno, es una sola columna.
 */
function detectarSeparador(texto: string): string | null {
  const muestra = texto.length > 12000 ? texto.slice(0, 12000) : texto;
  const cortada = muestra.length < texto.length;
  let mejor: { sep: string; puntos: number } | null = null;
  for (const sep of ['\t', ';', ',']) {
    let regs = tokenizar(muestra, sep, 40);
    if (cortada && regs.length > 1) regs = regs.slice(0, -1); // la última pudo quedar a medias
    regs = regs.filter((r) => !vacio(r));
    if (regs.length === 0) continue;
    // Las filas que sí se parten en 2 columnas o más (algunas filas pueden venir más cortas: «Quesillo,180»)
    const partidas = regs.filter((r) => r.celdas.length >= 2);
    const fraccion = partidas.length / regs.length;
    if (fraccion < 0.6) continue;
    const cuenta = new Map<number, number>();
    for (const r of partidas) cuenta.set(r.celdas.length, (cuenta.get(r.celdas.length) ?? 0) + 1);
    let moda = 0;
    let veces = 0;
    for (const [k, v] of cuenta) {
      if (v > veces || (v === veces && k > moda)) {
        moda = k;
        veces = v;
      }
    }
    const puntos = fraccion * 100 + moda;
    if (!mejor || puntos > mejor.puntos + 0.0001) mejor = { sep, puntos };
  }
  return mejor ? mejor.sep : null;
}

/* ───────────────────────── 3. Encabezados ───────────────────────── */

const palabrasDe = (celda: string) =>
  norm(celda)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

/** ¿A qué campo se parece el encabezado de una columna? `fuerza` 2 = muy seguro, 1 = más o menos, 0.5 = solo si no hay otra. */
function campoDeEncabezado(celda: string): { campo: Campo; fuerza: number } | null {
  const p = palabrasDe(celda);
  if (p.length === 0 || p.length > 6) return null;
  const tiene = (...ws: string[]) => ws.some((w) => p.includes(w));
  const junto = p.join(' ');
  // Lo que el comerciante paga o gana no es el precio al que vende
  const dineroAjeno = tiene('compra', 'costo', 'coste', 'proveedor', 'mayoreo', 'iva', 'utilidad', 'ganancia', 'margen');
  if (tiene('precio', 'precios', 'pvp', 'price', 'importe')) {
    if (dineroAjeno) return null;
    return { campo: 'precio', fuerza: tiene('venta', 'publico', 'pvp') ? 2 : 1 };
  }
  if (!dineroAjeno && (tiene('pv', 'pu', 'unitario', 'cuesta', 'tarifa', 'monto', 'valor') || ['p v', 'p u', 'p venta', 'p publico', 'p unitario'].includes(junto))) return { campo: 'precio', fuerza: 1 };
  // «Costo» a secas: casi siempre es lo que cuesta al cliente, pero solo se usa si no hay una columna de «precio»
  if (tiene('costo', 'coste') && !tiene('compra', 'proveedor', 'mayoreo', 'iva', 'utilidad', 'ganancia', 'margen')) return { campo: 'precio', fuerza: 0.5 };
  if (tiene('hay', 'disponible', 'disponibles', 'disponibilidad', 'existencia', 'existencias', 'stock', 'available', 'inventario')) return { campo: 'hay', fuerza: 2 };
  if (tiene('cantidad', 'cant', 'qty') && !tiene('producto', 'articulo', 'nombre', 'descripcion')) return { campo: 'hay', fuerza: 1 };
  if (tiene('categoria', 'categorias', 'subcategoria', 'rubro', 'departamento', 'depto', 'linea', 'familia', 'seccion', 'clasificacion', 'category', 'grupo')) return { campo: 'categoria', fuerza: 2 };
  if (tiene('unidad', 'unidades', 'um', 'medida', 'unit', 'vende')) return { campo: 'unidad', fuerza: 2 };
  if (tiene('nombre', 'producto', 'productos', 'articulo', 'articulos', 'descripcion', 'concepto', 'item', 'name', 'mercancia', 'detalle', 'platillo', 'material')) {
    if (tiene('codigo', 'clave', 'sku', 'barras', 'id', 'folio', 'cantidad')) return null;
    return { campo: 'nombre', fuerza: tiene('nombre') ? 2 : 1 };
  }
  if (tiene('presentacion', 'contenido', 'empaque')) return { campo: 'unidad', fuerza: 1 };
  if (tiene('tipo', 'clase')) return { campo: 'categoria', fuerza: 1 };
  return null;
}

const NOMBRES_SUELTOS = new Set(['nombre', 'producto', 'productos', 'articulo', 'articulos', 'descripcion', 'nombre del producto', 'name']);

function mapearColumnas(celdas: string[]): Record<Campo, number> {
  const res: Record<Campo, number> = { nombre: -1, precio: -1, unidad: -1, categoria: -1, hay: -1 };
  const fuerzas: Record<Campo, number> = { nombre: 0, precio: 0, unidad: 0, categoria: 0, hay: 0 };
  celdas.forEach((c, i) => {
    const r = campoDeEncabezado(c);
    if (!r) return;
    if (res[r.campo] === -1 || r.fuerza > fuerzas[r.campo]) {
      res[r.campo] = i;
      fuerzas[r.campo] = r.fuerza;
    }
  });
  return res;
}

/* ───────────────────────── 4. Cada dato ───────────────────────── */

/** El precio como lo escribe la gente: «$1,250.50», «1.250,50», «12,5», «28 pesos», «28/kg». Vacío o 0 = sin precio; algo raro = `mal`. */
export function leerPrecioCsv(texto: string): { valor?: number; mal?: boolean } {
  const s = texto.trim().replace(/^(?:mxn|mn|\$|\s)+/i, '');
  if (s === '') return {};
  const m = /^-?\d[\d.,]*/.exec(s);
  if (!m) return { mal: true };
  // Después del número solo se aceptan palabras de dinero («28 pesos», «28 c/u», «28/kg», «28 por kilo»); «1 litro» no es un precio
  const resto = s.slice(m[0].length).trim();
  if (resto !== '' && !/^(?:(?:pesos?|mxn|mn|m\.n\.)\s*)?(?:(?:c\/u|cu|pzas?\.?|piezas?|\/\s*[a-z]+\.?|(?:por|x|el|la)\s+[a-z]+\.?)\s*)?$/i.test(resto)) return { mal: true };
  let t = m[0].replace(/[.,]+$/, '');
  if (t.startsWith('-')) return { mal: true };
  const puntos = (t.match(/\./g) ?? []).length;
  const comas = (t.match(/,/g) ?? []).length;
  if (puntos > 0 && comas > 0) {
    // Los dos signos: el último es el decimal y el otro separa los miles
    const decimal = t.lastIndexOf('.') > t.lastIndexOf(',') ? '.' : ',';
    const miles = decimal === '.' ? ',' : '.';
    t = t.split(miles).join('');
    t = decimal === ',' ? t.replace(',', '.') : t;
  } else if (comas > 0) {
    const [antes, despues] = t.split(',');
    if (comas > 1) t = t.split(',').join('');
    else if (despues.length === 3 && antes !== '0' && antes.length <= 3) t = antes + despues; // «1,250» = mil doscientos cincuenta
    else t = `${antes}.${despues}`; // «12,5» = doce con cincuenta
  } else if (puntos > 1) {
    t = t.split('.').join(''); // «1.250.000»
  }
  if (!/^\d+(\.\d+)?$/.test(t)) return { mal: true };
  const n = Math.round(Number(t) * 100) / 100;
  if (!Number.isFinite(n) || n > PRECIO_MAXIMO || n > 1_000_000) return { mal: true };
  return n > 0 ? { valor: n } : {};
}

const SI = new Set(['si', 's', '1', 'true', 'verdadero', 'v', 'hay', 'disponible', 'x', 'yes', 'y', 'ok', '✓', '✔', 'existe', 'con existencia', 'en existencia', 'en stock', 'abierto']);
const NO = new Set(['no', 'n', '0', 'false', 'falso', 'f', 'agotado', 'agotada', 'nada', 'no hay', 'sin existencia', 'acabado', 'acabada', 'ya no', 'ninguno', 'sin stock', 'no disponible', 'agotados', '-']);

/** «sí», «no», «hay», «agotado», «1», «0»… y también existencias en número (más de 0 = hay). Vacío = no dice; otra cosa = `mal`. */
export function leerHay(texto: string): { valor?: boolean; mal?: boolean } {
  const t = norm(texto).trim().replace(/[.!¡?¿]/g, '').replace(/\s+/g, ' ');
  if (t === '') return {};
  if (SI.has(t)) return { valor: true };
  if (NO.has(t)) return { valor: false };
  if (/^\d+([.,]\d+)?$/.test(t)) return { valor: Number(t.replace(',', '.')) > 0 };
  return { mal: true };
}

/** Palabras con las que la gente nombra cada categoría → la categoría de Mercaboot. */
const ALIAS_CATEGORIA: [CategoriaProducto, string[]][] = [
  ['carne', ['carne', 'carnes', 'embutidos', 'carnes frias', 'salchichoneria', 'res', 'cerdo', 'carnes y embutidos']],
  ['ave', ['ave', 'aves', 'pollo', 'pollos', 'pollo y aves']],
  ['pescado', ['pescado', 'pescados', 'marisco', 'mariscos', 'pescados y mariscos']],
  ['lacteo', ['lacteo', 'lacteos', 'huevo', 'huevos', 'queso', 'quesos', 'cremeria', 'lacteos y huevo', 'lacteos y huevos']],
  ['masa', ['masa', 'tortilla', 'tortillas', 'tortilleria', 'tortillas y masa']],
  ['pan', ['pan', 'panes', 'panaderia', 'pan dulce']],
  ['verdura', ['verdura', 'verduras', 'vegetales', 'hortalizas', 'legumbres', 'hierbas', 'chiles']],
  ['fruta', ['fruta', 'frutas']],
  ['despensa', ['despensa', 'abarrotes', 'abarrotes y despensa', 'granos', 'semillas', 'enlatados', 'cereales', 'aceites', 'botanas', 'limpieza', 'higiene']],
  ['dulce', ['dulce', 'dulces', 'postre', 'postres', 'golosinas', 'chocolates', 'dulces y postres']],
  ['bebida', ['bebida', 'bebidas', 'refresco', 'refrescos', 'jugos', 'aguas', 'licores', 'cervezas', 'vinos']],
  ['preparado', ['preparado', 'preparados', 'comida', 'comida preparada', 'platillos', 'antojitos', 'guisados']],
  ['otro', ['otro', 'otros', 'varios', 'general', 'diversos']],
];

const PORCATEGORIA = new Map<string, CategoriaProducto>();
for (const [id, alias] of ALIAS_CATEGORIA) for (const a of alias) PORCATEGORIA.set(a, id);
for (const c of CATEGORIAS_PRODUCTO) {
  PORCATEGORIA.set(norm(c.nombre).replace(/\s+/g, ' '), c.id);
  PORCATEGORIA.set(c.id, c.id);
}

/** La categoría que dice la celda; si no se reconoce, `mal` (y el asistente la deduce del nombre del producto). */
export function leerCategoria(texto: string): { id?: CategoriaProducto; mal?: boolean } {
  const t = norm(texto).replace(/[^a-z0-9]+/g, ' ').trim();
  if (t === '') return {};
  const id = PORCATEGORIA.get(t);
  return id ? { id } : { mal: true };
}

/** Cómo se escriben las unidades más comunes; lo demás se deja como lo escribió la persona. */
const ALIAS_UNIDAD: Record<string, string> = {
  kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogramo: 'kg', kilogramos: 'kg',
  'medio kilo': 'medio kilo', '1/2 kg': 'medio kilo', '1/2 kilo': 'medio kilo', '½ kg': 'medio kilo', '½ kilo': 'medio kilo', 'medio kg': 'medio kilo', '500 g': 'medio kilo', '500 gr': 'medio kilo', '500 gramos': 'medio kilo',
  'cuarto de kilo': 'cuarto de kilo', 'cuarto kilo': 'cuarto de kilo', '1/4 kg': 'cuarto de kilo', '1/4 kilo': 'cuarto de kilo', '¼ kg': 'cuarto de kilo', '¼ kilo': 'cuarto de kilo', '250 g': 'cuarto de kilo', '250 gr': 'cuarto de kilo', '250 gramos': 'cuarto de kilo',
  litro: 'litro', litros: 'litro', lt: 'litro', lts: 'litro', l: 'litro',
  'medio litro': 'medio litro', '1/2 litro': 'medio litro', '½ litro': 'medio litro', '500 ml': 'medio litro',
  pieza: 'pieza', piezas: 'pieza', pza: 'pieza', pzas: 'pieza', pz: 'pieza', pzs: 'pieza', unidad: 'pieza', unidades: 'pieza', u: 'pieza', 'c/u': 'pieza', cu: 'pieza', 'cada uno': 'pieza',
  docena: 'docena', docenas: 'docena', doc: 'docena', 'media docena': 'media docena',
  paquete: 'paquete', paquetes: 'paquete', paq: 'paquete', pqt: 'paquete',
  bolsa: 'bolsa', bolsas: 'bolsa', caja: 'caja', cajas: 'caja', lata: 'lata', latas: 'lata', botella: 'botella', botellas: 'botella',
  manojo: 'manojo', manojos: 'manojo', atado: 'manojo', par: 'par', pares: 'par',
  porcion: 'porción', porciones: 'porción', orden: 'orden', ordenes: 'orden', rebanada: 'rebanada', rebanadas: 'rebanada',
};

/** «por kilo» → «kg», «Pza» → «pieza», «Bulto de 25 kg» → «bulto de 25 kg». Vacío = no dice. */
export function leerUnidad(texto: string): string | undefined {
  let t = texto.replace(/\s+/g, ' ').trim();
  if (t === '') return undefined;
  t = t.replace(/^(?:por|x|\/)\s*/i, '');
  if (t === '') return undefined;
  const clave = norm(t).replace(/\./g, '');
  // «1 kg» y «1 litro» son simplemente «kg» y «litro»
  const uno = /^1\s+(\S.*)$/.exec(clave);
  if (uno && Object.prototype.hasOwnProperty.call(ALIAS_UNIDAD, uno[1])) return ALIAS_UNIDAD[uno[1]];
  return (ALIAS_UNIDAD[clave] ?? t.toLowerCase()).slice(0, 60);
}

/** El nombre limpio: sin espacios de más, sin la comilla que pone la exportación, hasta 120 letras. */
export function limpiarNombre(texto: string): string {
  return texto
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^'(?=[=+\-@])/, '')
    .slice(0, 120)
    .trim();
}

/** La misma clave que usa el catálogo para saber si un producto ya está: sin acentos, mayúsculas ni espacios de más. */
export const claveDeNombre = (nombre: string) => norm(nombre).trim().replace(/\s+/g, ' ');

/* ───────────────────────── 5. Leer el archivo (sin pedir un formato exacto) ───────────────────────── */

export interface FilaCsv {
  /** Línea del archivo (la primera es la 1), para decirle a la persona dónde está el problema. */
  linea: number;
  /** De qué hoja del libro viene (solo si el libro traía varias). */
  hoja?: string;
  nombre: string;
  precio?: number;
  unidad?: string;
  categoria?: CategoriaProducto;
  /** Solo viene si la columna «hay» decía algo. */
  disponible?: boolean;
}

export interface AvisoCsv {
  linea: number;
  hoja?: string;
  nombre: string;
  motivo: string;
}

/**
 * Cómo se leyó la lista:
 *  · «encabezados»: la primera fila traía títulos y se usaron;
 *  · «contenido»: no había títulos (o faltaban) y las columnas se adivinaron por lo que trae cada una;
 *  · «lineas»: era texto suelto, un producto por renglón («Tomate $25 kg»).
 */
export type ModoDeLectura = 'encabezados' | 'contenido' | 'lineas';

export interface ColumnaLeida {
  campo: Campo;
  indice: number;
  /** El título de la columna, o «Columna C» si el archivo no trae títulos. */
  titulo: string;
  /** No decía qué era: se adivinó por lo que trae. */
  adivinada: boolean;
  /** Los primeros valores que trae (para que la persona vea si se equivocó). */
  ejemplos: string[];
}

/** Una columna del archivo, para que la persona pueda decir «esta es la de los precios». */
export interface ColumnaDelArchivo {
  indice: number;
  /** Cómo se le muestra: el título, o «Columna C · lo primero que trae». */
  etiqueta: string;
}

export interface OpcionesDeLectura {
  /** Lo que la persona corrigió: qué columna (0 = la primera) es cada cosa, o -1 si ninguna. */
  columnas?: Partial<Record<Campo, number>>;
}

export interface LecturaCsv {
  /** Filas que sirven, sin repetir (lo repetido dentro del archivo se cuenta aparte). */
  filas: FilaCsv[];
  /** Filas que se dejaron fuera, con el motivo. */
  problemas: AvisoCsv[];
  /** Filas que sí se toman, pero con un dato que no se entendió y se dejó en blanco. */
  avisos: AvisoCsv[];
  repetidasEnArchivo: number;
  /** El archivo traía más de 1,500 filas: las demás no se leyeron. */
  cortado: boolean;
  conEncabezado: boolean;
  /** Qué columna es cada dato (-1 = el archivo no lo trae). */
  columnas: Record<Campo, number>;
  modo: ModoDeLectura;
  columnasLeidas: ColumnaLeida[];
  columnasDelArchivo: ColumnaDelArchivo[];
  /** Títulos de sección que se usaron como categoría («Verduras», «Frutas»…). */
  secciones: string[];
  /** Filas que no eran productos (títulos, totales, títulos repetidos): se saltaron sin avisar de problema. */
  ignoradas: number;
  /** Si venía de un libro con varias hojas: las que se usaron y las que se dejaron fuera. */
  hojas: string[];
  hojasOmitidas: string[];
  /** El archivo no sirve (vacío, sin columna de nombres…): se explica en palabras. */
  error?: string;
}

const SIN_COLUMNAS: Record<Campo, number> = { nombre: -1, precio: -1, unidad: -1, categoria: -1, hay: -1 };

function lecturaVacia(modo: ModoDeLectura): LecturaCsv {
  return {
    filas: [],
    problemas: [],
    avisos: [],
    repetidasEnArchivo: 0,
    cortado: false,
    conEncabezado: false,
    columnas: { ...SIN_COLUMNAS },
    modo,
    columnasLeidas: [],
    columnasDelArchivo: [],
    secciones: [],
    ignoradas: 0,
    hojas: [],
    hojasOmitidas: [],
  };
}

/* ── Lo que parece cada cosa ── */

const tieneLetras = (s: string) => /[a-z]{2}/.test(norm(s));

/** «A», «B», … «Z», «AA»: como las nombra Excel. */
function letraDeColumna(i: number): string {
  let n = i + 1;
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

const UNIDADES_EXTRA = new Set([
  'bulto', 'costal', 'saco', 'tarro', 'frasco', 'sobre', 'charola', 'tira', 'rollo', 'cubeta', 'garrafon', 'vaso', 'plato', 'metro', 'mt', 'mts', 'm',
  'tanque', 'bote', 'barra', 'gramo', 'gramos', 'g', 'gr', 'grs', 'ml', 'oz', 'lb', 'libra', 'libras', 'onza', 'onzas', 'mililitro', 'mililitros',
]);
const tieneAlias = (k: string) => Object.prototype.hasOwnProperty.call(ALIAS_UNIDAD, k) || UNIDADES_EXTRA.has(k);

/** ¿Esto es una unidad de venta («kg», «pieza», «1 litro», «bulto de 25 kg», «por kilo»)? */
export function pareceUnidad(texto: string): boolean {
  const t = texto.replace(/\s+/g, ' ').trim();
  if (t === '' || t.length > 28) return false;
  const clave = norm(t.replace(/^(?:por|x|el|la|cada|\/)\s*/i, ''))
    .replace(/\./g, '')
    .trim();
  if (clave === '' || /^\d+([.,]\d+)?$/.test(clave)) return false;
  if (tieneAlias(clave)) return true;
  const a = /^(?:\d+(?:[.,]\d+)?|\d+\/\d+|½|¼|¾)\s*([a-z]+)$/.exec(clave);
  if (a && tieneAlias(a[1])) return true;
  const b = /^([a-z]+)\s+de\s+\d+(?:[.,]\d+)?\s*([a-z]+)$/.exec(clave);
  return !!b && tieneAlias(b[1]) && tieneAlias(b[2]);
}

/** ¿Parece un número de dinero (aunque sea 0)? */
const pareceDinero = (v: string) => leerPrecioCsv(v).valor !== undefined || /^(?:\$|\s)*0+(?:[.,]0+)?$/.test(v.trim());
/** ¿Se ve como precio? (con «$», con centavos o con «pesos»). */
const pareceConSigno = (v: string) => /\$/.test(v) || /\d[.,]\d{1,2}\s*$/.test(v) || /pesos|mxn/i.test(v);
/** Códigos de barras, claves y folios: no son ni nombres ni precios. */
function pareceCodigo(v: string): boolean {
  const t = v.trim();
  if (/^\d{6,}$/.test(t)) return true;
  return /^[a-z0-9][a-z0-9\-_./]{2,19}$/i.test(t) && /\d/.test(t) && /[a-z]/i.test(t) && !pareceDinero(t) && !pareceUnidad(t);
}
const palabraSiNo = (v: string) => {
  const t = norm(v).trim().replace(/[.!¡?¿]/g, '').replace(/\s+/g, ' ');
  return SI.has(t) || NO.has(t);
};
const esTodoMayusculas = (t: string) => t === t.toUpperCase() && t !== t.toLowerCase() && /[A-ZÁÉÍÓÚÑ]{2}/.test(t) && !/\d/.test(t);

interface Perfil {
  indice: number;
  llenas: number;
  dinero: number;
  conSigno: number;
  codigos: number;
  secuencial: boolean;
  letras: number;
  unidad: number;
  categoria: number;
  siNo: number;
  /** Hay al menos una palabra (no solo 1 y 0). */
  conPalabras: boolean;
  distintos: number;
  unicos: number;
  largo: number;
}

/** Cómo es lo que trae una columna: cuántas celdas parecen dinero, unidades, categorías, códigos, nombres… */
function perfilar(filas: Registro[], indice: number): Perfil {
  const vals: string[] = [];
  for (const r of filas) {
    const v = (r.celdas[indice] ?? '').trim();
    if (v !== '') vals.push(v);
  }
  const n = vals.length;
  const frac = (f: (v: string) => boolean) => (n === 0 ? 0 : vals.filter(f).length / n);
  const enteros = vals.map((v) => (/^\d{1,9}$/.test(v) ? Number(v) : NaN));
  let seguidos = 0;
  for (let i = 1; i < enteros.length; i++) if (enteros[i] === enteros[i - 1] + 1) seguidos += 1;
  return {
    indice,
    llenas: n,
    dinero: frac(pareceDinero),
    conSigno: frac(pareceConSigno),
    codigos: frac(pareceCodigo),
    secuencial: n >= 4 && enteros.every((x) => !Number.isNaN(x)) && seguidos >= (n - 1) * 0.8,
    letras: frac(tieneLetras),
    unidad: frac(pareceUnidad),
    categoria: frac((v) => leerCategoria(v).id !== undefined),
    siNo: frac(palabraSiNo),
    conPalabras: vals.some((v) => palabraSiNo(v) && !/^\d+$/.test(v)),
    distintos: new Set(vals.map(claveDeNombre)).size,
    unicos: n === 0 ? 0 : new Set(vals.map(claveDeNombre)).size / n,
    largo: n === 0 ? 0 : vals.reduce((s, v) => s + v.length, 0) / n,
  };
}

/**
 * Adivina qué columna es cada cosa mirando lo que trae, sin necesitar títulos:
 * unidades («kg», «pieza»), sí/no, categorías conocidas, el nombre (el texto más variado y largo) y el precio (números con «$» o
 * centavos, a la derecha del nombre; sin tomar los códigos de barras ni los folios). Solo llena lo que falta.
 */
function adivinarColumnas(filas: Registro[], dada: Record<Campo, number>, ancho: number, soloEsenciales: boolean): Record<Campo, number> {
  const col = { ...dada };
  const usadas = new Set(CAMPOS.map((c) => col[c]).filter((i) => i >= 0));
  const perfiles: Perfil[] = [];
  for (let i = 0; i < ancho; i++) if (!usadas.has(i)) perfiles.push(perfilar(filas, i));
  const libres = () => perfiles.filter((p) => !usadas.has(p.indice) && p.llenas > 0);
  const tomar = (campo: Campo, p: Perfil | undefined) => {
    if (!p) return;
    col[campo] = p.indice;
    usadas.add(p.indice);
  };
  const mejor = (lista: Perfil[], puntaje: (p: Perfil) => number) => lista.reduce<Perfil | undefined>((m, p) => (!m || puntaje(p) > puntaje(m) ? p : m), undefined);
  const esCodigo = (p: Perfil) => p.codigos >= 0.5 || p.secuencial;

  if (!soloEsenciales) {
    if (col.unidad < 0) tomar('unidad', mejor(libres().filter((p) => p.unidad >= 0.6 && !esCodigo(p)), (p) => p.unidad - p.indice * 0.01));
    if (col.hay < 0) tomar('hay', mejor(libres().filter((p) => p.siNo >= 0.7 && (p.conPalabras || (p.distintos <= 2 && p.llenas >= 3))), (p) => p.siNo - p.indice * 0.01));
    if (col.categoria < 0) tomar('categoria', mejor(libres().filter((p) => p.categoria >= 0.5 && p.unicos <= 0.7 && p.llenas >= 3), (p) => p.categoria - p.indice * 0.01));
  }
  if (col.nombre < 0) {
    tomar('nombre', mejor(libres().filter((p) => p.letras >= 0.6 && !esCodigo(p)), (p) => p.letras * 3 + p.unicos * 2 + Math.min(p.largo, 25) / 25 - p.categoria * 1.5 - p.indice * 0.1));
  }
  if (col.precio < 0) {
    const nombre = col.nombre;
    tomar('precio', mejor(libres().filter((p) => p.dinero >= 0.5 && !esCodigo(p)), (p) => p.conSigno * 3 + p.dinero * 2 + (p.indice > nombre ? 1 : 0) - p.indice * 0.01));
  }
  if (!soloEsenciales && col.categoria < 0) tomar('categoria', mejor(libres().filter((p) => p.categoria >= 0.5), (p) => p.categoria - p.indice * 0.01));
  return col;
}

/* ── Títulos de sección, títulos de la hoja, totales ── */

const PALABRAS_DE_TITULO = /\b(lista|precios?|catalogo|inventario|menu|vigente|vigencia|actualizad[oa]|fecha|telefono|whatsapp|direccion|www|reporte)\b|@/;
/** Notas y avisos que la gente escribe entre los productos: no son productos. */
const ES_NOTA = /^(?:notas?|nota importante|importante|ojo|aviso|avisos|observaciones?|precios sujetos|sujetos? a cambios?|horarios?|tel|telefono|whatsapp|direccion)\b\s*[:.]?/;
const ES_TOTAL = /^(?:gran )?(?:total|subtotal|suma|iva|total general)\s*[:.]?$/;

interface ContextoDeTitulo {
  antesVacia: boolean;
  primera: boolean;
  mayusDeLista: boolean;
  hayProductosAntes: boolean;
}

/**
 * ¿Esta fila de una sola celda es un título de sección («VERDURAS», «Frutas:») o un título de la hoja («Lista de precios 2026»)?
 * Una sección cambia la categoría de lo que sigue; un título de la hoja se salta.
 */
function comoTitulo(texto: string, ctx: ContextoDeTitulo): { tipo: 'seccion' | 'titulo'; nombre: string; categoria?: CategoriaProducto } | null {
  let t = texto.replace(/\s+/g, ' ').trim();
  if (!tieneLetras(t) || t.length > 60) return null;
  const dosPuntos = /:\s*$/.test(t);
  t = t.replace(/\s*:+\s*$/, '').replace(/^[-–—•*·\s]+|[-–—\s]+$/g, '');
  if (!tieneLetras(t)) return null;
  const categoria = leerCategoria(t).id;
  if (ES_NOTA.test(norm(t)) && !/\$/.test(t)) return { tipo: 'titulo', nombre: t };
  if (!ctx.hayProductosAntes && PALABRAS_DE_TITULO.test(norm(t))) return { tipo: 'titulo', nombre: t };
  if (dosPuntos || (!ctx.mayusDeLista && esTodoMayusculas(t)) || (categoria && (ctx.antesVacia || ctx.primera))) return { tipo: 'seccion', nombre: t, ...(categoria ? { categoria } : {}) };
  return null;
}

/* ── Armar una fila de producto ── */

interface Cruda {
  linea: number;
  nombre: string;
  precio: string;
  unidad: string;
  categoria: string;
  hay: string;
  /** La categoría del título de sección bajo el que está. */
  deSeccion?: CategoriaProducto;
  /** La unidad que venía pegada al precio o al nombre («28/kg», «$25 el kilo»). */
  unidadAparte?: string;
}

function agregarFila(res: LecturaCsv, vistos: Set<string>, c: Cruda): void {
  const nombre = limpiarNombre(c.nombre);
  if (nombre === '') {
    res.problemas.push({ linea: c.linea, nombre: [c.precio, c.unidad, c.categoria, c.hay].filter(Boolean).join(' · ').slice(0, 60), motivo: 'Falta el nombre del producto.' });
    return;
  }
  if (!/[a-z]/.test(norm(nombre))) {
    res.problemas.push({ linea: c.linea, nombre, motivo: 'El nombre no parece el de un producto (no tiene letras).' });
    return;
  }
  const clave = claveDeNombre(nombre);
  if (vistos.has(clave)) {
    res.repetidasEnArchivo += 1;
    return;
  }
  vistos.add(clave);

  const fila: FilaCsv = { linea: c.linea, nombre };
  const p = leerPrecioCsv(c.precio);
  if (p.valor !== undefined) fila.precio = p.valor;
  else if (p.mal) res.avisos.push({ linea: c.linea, nombre, motivo: `El precio «${c.precio.slice(0, 20)}» no se entiende; se agrega sin precio.` });

  const unidad = leerUnidad(c.unidad) ?? c.unidadAparte ?? unidadDelPrecio(c.precio);
  if (unidad) fila.unidad = unidad;

  const cat = leerCategoria(c.categoria);
  // Una categoría que no conozco no es problema: el asistente la deduce del nombre. No se avisa fila por fila.
  const categoria = cat.id ?? c.deSeccion;
  if (categoria) fila.categoria = categoria;

  const h = leerHay(c.hay);
  if (h.valor !== undefined) fila.disponible = h.valor;
  else if (h.mal) res.avisos.push({ linea: c.linea, nombre, motivo: `«${c.hay.slice(0, 20)}» no dice si hay o no; se deja como disponible.` });
  res.filas.push(fila);
}

/** Si el precio trae la unidad pegada («28/kg», «28 por kilo», «28 c/u»), la unidad. */
function unidadDelPrecio(texto: string): string | undefined {
  const s = texto.trim().replace(/^(?:mxn|mn|\$|\s)+/i, '');
  const m = /^-?\d[\d.,]*\s*(?:pesos?\s*)?(?:\/|por\s+|x\s+|el\s+|la\s+|c\/)\s*([a-zñ.]+)$/i.exec(s);
  return m && pareceUnidad(m[1]) ? leerUnidad(m[1]) : undefined;
}

/* ── Leer una tabla (CSV, Excel, filas copiadas) ── */

interface Intento {
  lectura: LecturaCsv;
  /** Sin precios claros ni columna de precios: tal vez era texto suelto. */
  sinPrecios: boolean;
}

function leerTabla(texto: string, sep: string | null, opciones: OpcionesDeLectura): Intento {
  const base = lecturaVacia('contenido');
  // Se lee un poco más del tope: algunas filas de título antes del encabezado y una más para saber si el archivo traía de sobra
  const regs = tokenizar(texto, sep, MAX_FILAS + 8).filter((r) => !vacio(r));
  if (regs.length === 0) return { lectura: { ...base, error: 'El archivo no tiene ninguna fila con datos.' }, sinPrecios: false };

  // ¿Alguna de las primeras filas es el encabezado? (puede haber un título antes)
  let columnas: Record<Campo, number> | null = null;
  let filaDeEncabezado = -1;
  for (let k = 0; k < Math.min(6, regs.length); k++) {
    const m = mapearColumnas(regs[k].celdas);
    const reconocidos = CAMPOS.filter((c) => m[c] !== -1).length;
    const celdasConTexto = regs[k].celdas.filter((c) => c.trim() !== '');
    const soloNombre = k === 0 && reconocidos === 1 && m.nombre !== -1 && celdasConTexto.length === 1 && NOMBRES_SUELTOS.has(palabrasDe(celdasConTexto[0]).join(' '));
    let acepta = m.nombre !== -1 && (reconocidos >= 2 || soloNombre);
    if (!acepta && m.nombre === -1 && reconocidos >= 1) {
      // Títulos que no dicen cuál es el nombre («Fruta | Precio»): sirven si debajo hay precios de verdad
      const siguiente = regs.slice(k + 1).find((r) => !vacio(r));
      const sinNumeros = regs[k].celdas.every((c) => c.trim() === '' || !pareceDinero(c));
      acepta = sinNumeros && (reconocidos >= 2 || (m.precio !== -1 && !!siguiente && leerPrecioCsv(siguiente.celdas[m.precio] ?? '').valor !== undefined));
    }
    if (acepta) {
      columnas = m;
      filaDeEncabezado = k;
      break;
    }
  }

  const conEncabezado = columnas !== null;
  const datos = regs.slice(filaDeEncabezado + 1);
  if (datos.length === 0) return { lectura: { ...base, conEncabezado, error: 'El archivo solo tiene los títulos de las columnas; faltan los productos.' }, sinPrecios: false };
  const titulos = conEncabezado ? regs[filaDeEncabezado].celdas.map((c) => c.trim()) : [];

  const ancho = Math.min(
    MAX_COLUMNAS,
    datos.reduce((m, r) => Math.max(m, r.celdas.length), conEncabezado ? titulos.length : 0),
  );
  const llenasDe = (r: Registro) => r.celdas.filter((c) => c.trim() !== '').length;
  // Para adivinar solo cuentan las filas con datos de varias columnas (no los títulos de sección)
  const parejas = ancho >= 2 ? datos.filter((r) => llenasDe(r) >= 2) : datos;
  const muestra = (parejas.length > 0 ? parejas : datos).slice(0, 300);

  // Lo que dicen los títulos; lo que falta se adivina por lo que trae cada columna
  const dichas = columnas;
  const deTitulos = new Set<Campo>(dichas ? CAMPOS.filter((c) => dichas[c] !== -1) : []);
  let col = adivinarColumnas(muestra, dichas ?? { ...SIN_COLUMNAS }, ancho, conEncabezado);
  col = revisarPorContenido(col, muestra, ancho, deTitulos);

  // Lo que corrigió la persona manda sobre todo lo demás
  const corregidas = new Set<Campo>();
  for (const campo of CAMPOS) {
    const v = opciones.columnas?.[campo];
    if (v === undefined) continue;
    const i = v >= 0 && v < ancho ? v : -1;
    const prueba = { ...col };
    // Una columna no puede ser dos cosas a la vez: la que se elige se la quita a la otra
    for (const otro of CAMPOS) if (otro !== campo && i >= 0 && prueba[otro] === i) prueba[otro] = -1;
    prueba[campo] = i;
    // Sin la columna de nombres no hay lista: esa corrección no se acepta
    if (prueba.nombre === -1) continue;
    for (const c of CAMPOS) col[c] = prueba[c];
    corregidas.add(campo);
  }

  if (col.nombre === -1) {
    return {
      lectura: { ...base, conEncabezado, error: 'No encontré la columna con los nombres de los productos. Revisa que el archivo tenga una columna con el nombre de cada producto.' },
      sinPrecios: false,
    };
  }

  const res = lecturaVacia(conEncabezado ? 'encabezados' : 'contenido');
  res.conEncabezado = conEncabezado;
  res.columnas = col;

  const celda = (r: Registro, i: number) => (i >= 0 && i < r.celdas.length ? r.celdas[i].trim() : '');
  const etiquetaDe = (i: number) => {
    const t = titulos[i] ?? '';
    if (t !== '') return t.slice(0, 28);
    const ej = datos.map((r) => celda(r, i)).find((v) => v !== '');
    return `Columna ${letraDeColumna(i)}${ej ? ` · ${ej.slice(0, 14)}` : ''}`;
  };
  const ejemplosDe = (i: number) => {
    const vistos: string[] = [];
    for (const r of datos.slice(0, 200)) {
      const v = celda(r, i).slice(0, 14);
      if (v !== '' && !vistos.includes(v)) vistos.push(v);
      if (vistos.length >= 3) break;
    }
    return vistos;
  };
  res.columnasDelArchivo = Array.from({ length: ancho }, (_, i) => ({ indice: i, etiqueta: etiquetaDe(i) }));
  res.columnasLeidas = CAMPOS.filter((c) => col[c] !== -1).map((c) => ({
    campo: c,
    indice: col[c],
    titulo: titulos[col[c]] ? titulos[col[c]].slice(0, 28) : `Columna ${letraDeColumna(col[c])}`,
    adivinada: !deTitulos.has(c) || corregidas.has(c),
    ejemplos: ejemplosDe(col[c]),
  }));

  // Sin títulos, ¿la primera fila es una fila de títulos que no reconocí? (texto donde los demás tienen precio)
  let desde = 0;
  if (!conEncabezado && col.precio !== -1 && datos.length >= 3) {
    const t = celda(datos[0], col.precio);
    const resto = datos.slice(1, 40).map((r) => celda(r, col.precio)).filter(Boolean);
    if (t !== '' && t.length <= 30 && !/\d/.test(t) && leerPrecioCsv(t).mal && resto.length >= 2 && resto.filter((v) => leerPrecioCsv(v).valor !== undefined).length >= resto.length * 0.8) {
      desde = 1;
      res.ignoradas += 1;
    }
  }

  // ¿La lista está toda en mayúsculas? Entonces las mayúsculas no marcan secciones
  const conNombre = parejas.filter((r) => tieneLetras(celda(r, col.nombre)));
  const mayusDeLista = conNombre.length >= 3 && conNombre.filter((r) => esTodoMayusculas(celda(r, col.nombre))).length >= conNombre.length * 0.7;

  const vistos = new Set<string>();
  let seccion: CategoriaProducto | undefined;
  let hayProductos = false;
  let previa: Registro | undefined;
  let conPrecio = 0;
  let conSignoEnNombre = 0;
  let leidas = 0;

  for (let n = desde; n < datos.length; n++) {
    const r = datos[n];
    const antesVacia = previa === undefined ? false : r.linea > previa.linea + 1;
    const primera = n === desde;
    previa = r;
    if (leidas >= MAX_FILAS) {
      res.cortado = true;
      break;
    }
    const nombreCelda = celda(r, col.nombre);

    // Títulos que se repiten (otra hoja, otra página) y totales
    const reconocidas = r.celdas.map((c) => campoDeEncabezado(c)?.campo).filter((x): x is Campo => !!x);
    if (new Set(reconocidas).size >= 2 && r.celdas.every((c) => c.trim() === '' || !pareceDinero(c))) {
      res.ignoradas += 1;
      continue;
    }
    if (ES_TOTAL.test(norm(nombreCelda).trim())) {
      res.ignoradas += 1;
      continue;
    }

    // Una fila con una sola celda de texto: título de sección o título de la hoja
    if (ancho >= 2 && llenasDe(r) === 1) {
      const unica = r.celdas.find((c) => c.trim() !== '') ?? '';
      const t = comoTitulo(unica, { antesVacia, primera: primera || !hayProductos, mayusDeLista, hayProductosAntes: hayProductos });
      if (t) {
        if (t.tipo === 'seccion') {
          seccion = t.categoria;
          if (t.categoria && !res.secciones.includes(t.nombre)) res.secciones.push(t.nombre);
        }
        res.ignoradas += 1;
        continue;
      }
    }

    const textoPrecio = celda(r, col.precio);
    hayProductos = true;
    const antes = res.filas.length;
    agregarFila(res, vistos, {
      linea: r.linea,
      nombre: nombreCelda,
      precio: textoPrecio,
      unidad: celda(r, col.unidad),
      categoria: celda(r, col.categoria),
      hay: celda(r, col.hay),
      deSeccion: seccion,
    });
    if (res.filas.length > antes) {
      leidas += 1;
      const f = res.filas[res.filas.length - 1];
      if (f.precio !== undefined) conPrecio += 1;
      if (/\$/.test(f.nombre)) conSignoEnNombre += 1;
    }
  }

  const sinPrecios = col.precio === -1 || (res.filas.length > 0 && (conPrecio === 0 || conSignoEnNombre >= res.filas.length * 0.2));
  if (res.filas.length === 0 && !res.error) {
    res.error = res.problemas.length > 0 ? 'Ninguna fila tiene un nombre de producto que se pueda usar.' : 'No encontré productos en el archivo.';
  }
  return { lectura: res, sinPrecios };
}

/**
 * Los títulos pueden mentir: «Cantidad» con puros «500 g» es la unidad, no si hay; «Producto» con puros códigos no es el nombre.
 * Aquí se comprueban contra lo que trae la columna.
 */
function revisarPorContenido(col: Record<Campo, number>, filas: Registro[], ancho: number, deTitulos: Set<Campo>): Record<Campo, number> {
  const res = { ...col };
  if (res.hay >= 0 && deTitulos.has('hay')) {
    const p = perfilar(filas, res.hay);
    const numerica = p.dinero >= 0.6 && p.conSigno < 0.3;
    if (!(p.siNo >= 0.6 || numerica) && p.llenas > 0) {
      if (p.unidad >= 0.6 && res.unidad === -1) res.unidad = res.hay;
      res.hay = -1;
    }
  }
  if (res.nombre >= 0 && deTitulos.has('nombre')) {
    const p = perfilar(filas, res.nombre);
    if (p.llenas > 0 && (p.codigos >= 0.7 || p.secuencial)) {
      // El título decía «producto», pero lo que trae son claves: el nombre debe estar en otra columna
      res.nombre = -1;
      const otras = adivinarColumnas(filas, { ...res }, ancho, true);
      if (otras.nombre !== -1) res.nombre = otras.nombre;
      else res.nombre = col.nombre;
    }
  }
  return res;
}

/* ── Leer texto suelto: un producto por renglón ── */

/** Quita viñetas y números de lista: «- Tomate $25», «1. Tomate», «• Tomate». */
function limpiarLinea(raw: string): string {
  return raw
    .replace(/\t+/g, ' ')
    .replace(/^[\s\-–—•*·▪●○◦→>✓✔]+(?=\S)/, '')
    .replace(/^\d{1,3}\s*[.)]\s+(?=\S)/, '')
    .replace(/^"(.*)"$/, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

const PALABRAS_DE_UNIDAD = [...Object.keys(ALIAS_UNIDAD), ...UNIDADES_EXTRA]
  .filter((k) => /^[a-z]+(?: [a-z]+)*$/.test(k))
  .sort((a, b) => b.length - a.length)
  .join('|');
const UNIDAD_AL_FINAL = new RegExp(`^(.*?)\\s+(\\d[\\d.,]*)\\s*(?:\\/|por\\s+|x\\s+|el\\s+|la\\s+)?(${PALABRAS_DE_UNIDAD}|c\\/u)\\.?$`, 'i');

/** «el kilo», «/kg», «c/u», «kg»: la unidad que sigue a un precio; vacío si lo que sigue no es una unidad. */
function unidadDelResto(resto: string): string | undefined {
  const t = resto
    .trim()
    .replace(/^(?:pesos?|mxn|m\.n\.)\s*/i, '')
    .replace(/^(?:de\s+)?(?:por|x|el|la|cada|\/)\s*/i, '')
    .replace(/[.,;)]+$/, '')
    .trim();
  return t !== '' && pareceUnidad(t) ? leerUnidad(t) : undefined;
}

interface Candidata {
  nombre: string;
  precio: string;
  unidad?: string;
}

/** Un renglón con el precio bien marcado: «Tomate $25 kg», «Tomate - 25», «Tomate: 25», «Tomate ..... 25», «Tomate 25 pesos», «$25 Tomate». */
function lineaConPrecioClaro(t: string): Candidata | null {
  let m = /^(.*?[a-zñáéíóú].*?)\s*[-–—:=\s]*\$\s*(\d[\d.,]*)(.*)$/i.exec(t);
  if (m) return { nombre: m[1], precio: m[2], unidad: unidadDelResto(m[3]) };
  m = /^\$\s*(\d[\d.,]*)\s*[-–—:=]?\s*(\S.*[a-zñáéíóú].*)$/i.exec(t);
  if (m) return { nombre: m[2], precio: m[1] };
  m = /^(.*?[a-zñáéíóú].*?)\s*(?:\.{2,}|…|·{2,}|_{2,})\s*(\d[\d.,]*)(.*)$/i.exec(t);
  if (m) return { nombre: m[1], precio: m[2], unidad: unidadDelResto(m[3]) };
  m = /^(.*?[a-zñáéíóú].*?)\s+(\d[\d.,]*)\s*(?:pesos?|mxn|m\.n\.)\b(.*)$/i.exec(t);
  if (m) return { nombre: m[1], precio: m[2], unidad: unidadDelResto(m[3]) };
  m = /^(.*?[a-zñáéíóú].*?)\s*[-–—:=]\s*(\d[\d.,]*)(.*)$/i.exec(t);
  if (m && (m[3].trim() === '' || unidadDelResto(m[3]) !== undefined)) return { nombre: m[1], precio: m[2], unidad: unidadDelResto(m[3]) };
  m = /^(\d[\d.,]*)\s*[-–—:=]\s*(\S.*[a-zñáéíóú].*)$/i.exec(t);
  if (m) return { nombre: m[2], precio: m[1] };
  return null;
}

/** «Tomate 25» y «Tomate 25 kg»: el precio es el último número. Solo se usa si casi todos los renglones son así. */
const lineaConNumeroAlFinal = (t: string): Candidata | null => {
  const m = /^(.*?[a-zñáéíóú].*?)\s+(\d[\d.,]*)$/i.exec(t);
  return m ? { nombre: m[1], precio: m[2] } : null;
};
const lineaConNumeroYUnidad = (t: string): Candidata | null => {
  const m = UNIDAD_AL_FINAL.exec(t);
  return m && tieneLetras(m[1]) ? { nombre: m[1], precio: m[2], unidad: leerUnidad(m[3]) } : null;
};

function leerLineas(texto: string): LecturaCsv {
  const res = lecturaVacia('lineas');
  res.columnas = { ...SIN_COLUMNAS, nombre: 0 };
  const crudas = texto.split(/\r\n|\r|\n/).map((raw, i) => ({ linea: i + 1, t: limpiarLinea(raw) }));
  const lineas = crudas.filter((l) => l.t !== '');
  if (lineas.length === 0) return { ...res, error: 'El archivo no tiene ninguna fila con datos.' };
  // Una sola columna con su título arriba («Producto»): el título no es un producto
  if (NOMBRES_SUELTOS.has(palabrasDe(lineas[0].t).join(' '))) {
    lineas.shift();
    res.conEncabezado = true;
    res.ignoradas += 1;
    if (lineas.length === 0) return { ...res, error: 'El archivo solo tiene los títulos de las columnas; faltan los productos.' };
  }

  const mayusculas = lineas.filter((l) => tieneLetras(l.t) && esTodoMayusculas(l.t));
  const mayusDeLista = lineas.length >= 3 && mayusculas.length >= lineas.length * 0.7;

  // 1. Secciones y títulos
  type Linea = { linea: number; t: string; seccion?: { categoria?: CategoriaProducto; nombre: string } | 'titulo' };
  const marcadas: Linea[] = [];
  let hayProductos = false;
  let previa = 0;
  for (const l of lineas) {
    const t = comoTitulo(l.t, { antesVacia: previa > 0 && l.linea > previa + 1, primera: !hayProductos, mayusDeLista, hayProductosAntes: hayProductos });
    previa = l.linea;
    // Una línea con precio no es un título, aunque esté en mayúsculas
    if (t && (t.tipo === 'titulo' ? !/\$/.test(l.t) : !/\d/.test(l.t))) marcadas.push({ ...l, seccion: t.tipo === 'titulo' ? 'titulo' : { categoria: t.categoria, nombre: t.nombre } });
    else {
      marcadas.push(l);
      hayProductos = true;
    }
  }

  // 2. Precios bien marcados; y si casi todos los renglones terminan en número, también el número suelto
  const productos = marcadas.filter((l) => !l.seccion);
  const claras = productos.map((l) => lineaConPrecioClaro(l.t));
  const finales = productos.map((l) => lineaConNumeroAlFinal(l.t));
  const conUnidad = productos.map((l) => lineaConNumeroYUnidad(l.t));
  const cuantas = (a: (Candidata | null)[]) => a.filter(Boolean).length;
  // El número suelto al final es ambiguo («Leche 1 litro»): solo cuenta como precio si casi todos los renglones son así
  const umbral = Math.max(2, Math.ceil(productos.length * 0.6));
  const umbralConUnidad = Math.max(3, Math.ceil(productos.length * 0.75));
  const modoSuelto: 'final' | 'unidad' | null =
    cuantas(claras) + cuantas(finales.filter((f, i) => !claras[i] && f)) >= umbral
      ? 'final'
      : cuantas(claras) + cuantas(conUnidad.filter((f, i) => !claras[i] && f)) >= umbralConUnidad
        ? 'unidad'
        : null;

  const vistos = new Set<string>();
  let seccion: CategoriaProducto | undefined;
  let i = 0;
  for (const l of marcadas) {
    if (leidasDe(res) >= MAX_FILAS) {
      res.cortado = true;
      break;
    }
    if (l.seccion) {
      if (l.seccion !== 'titulo') {
        seccion = l.seccion.categoria;
        if (l.seccion.categoria && !res.secciones.includes(l.seccion.nombre)) res.secciones.push(l.seccion.nombre);
      }
      res.ignoradas += 1;
      continue;
    }
    const cand = claras[i] ?? (modoSuelto === 'final' ? finales[i] : modoSuelto === 'unidad' ? conUnidad[i] : null);
    i += 1;
    if (ES_TOTAL.test(norm(l.t).trim())) {
      res.ignoradas += 1;
      continue;
    }
    const limpio = (s: string) => s.replace(/[\s\-–—:=.·_…,]+$/g, '').replace(/^[\s\-–—:=.·_…]+/g, '');
    agregarFila(res, vistos, {
      linea: l.linea,
      nombre: cand ? limpio(cand.nombre) : l.t,
      precio: cand?.precio ?? '',
      unidad: '',
      categoria: '',
      hay: '',
      deSeccion: seccion,
      unidadAparte: cand?.unidad,
    });
  }
  if (res.filas.length === 0) res.error = res.problemas.length > 0 ? 'Ninguna fila tiene un nombre de producto que se pueda usar.' : 'No encontré productos en el archivo.';
  return res;
}
const leidasDe = (r: LecturaCsv) => r.filas.length + r.repetidasEnArchivo;

/* ── Lo que usa la pantalla ── */

/** Qué tan bien salió una lectura: premia los precios que se encontraron y castiga los nombres con «$» pegado. */
function puntaje(l: LecturaCsv): number {
  if (l.error) return -1;
  return l.filas.reduce((s, f) => s + (f.precio !== undefined ? 3 : 0) - (/\$/.test(f.nombre) ? 3 : 0), 0) - l.problemas.length;
}

/**
 * Lee un CSV (o texto pegado desde Excel o Google Sheets, o una lista escrita a mano) y lo convierte en productos.
 * No pide un formato: con o sin títulos, en cualquier orden de columnas, con títulos de sección, o texto suelto («Tomate $25 kg»).
 */
export function leerCsv(texto: string, opciones: OpcionesDeLectura = {}): LecturaCsv {
  let t = texto.replace(/^﻿/, '');
  let sep: string | null;
  // Excel a veces pone «sep=;» en la primera línea (esa línea no cuenta como dato, pero sí para decir en qué línea está cada cosa)
  const marca = /^sep=(.)\r?\n/i.exec(t);
  let desfase = 0;
  if (marca) {
    sep = marca[1];
    t = t.slice(marca[0].length);
    desfase = 1;
  } else sep = detectarSeparador(t);

  let final: LecturaCsv;
  if (sep === null) final = leerLineas(t);
  else {
    const tabla = leerTabla(t, sep, opciones);
    final = tabla.lectura;
    // Si no se ven precios por columnas (o quedaron pegados al nombre), tal vez era texto suelto con comas
    if (opciones.columnas === undefined && (tabla.lectura.error || tabla.sinPrecios)) {
      const lineas = leerLineas(t);
      if (puntaje(lineas) > puntaje(tabla.lectura)) final = lineas;
    }
  }
  if (desfase === 0) return final;
  const mover = <T extends { linea: number }>(l: T[]): T[] => l.map((x) => ({ ...x, linea: x.linea + desfase }));
  return { ...final, filas: mover(final.filas), problemas: mover(final.problemas), avisos: mover(final.avisos) };
}

export interface HojaDeTexto {
  nombre: string;
  texto: string;
}

/**
 * Lee un libro con varias hojas: cada hoja se lee sola (pueden tener columnas distintas), el nombre de la hoja sirve de categoría si
 * es una categoría conocida («Verduras»), y las hojas que no parecen lista de productos (notas, instrucciones) se dejan fuera.
 */
export function leerHojas(hojas: HojaDeTexto[], opciones: OpcionesDeLectura = {}): LecturaCsv {
  if (hojas.length === 0) return { ...lecturaVacia('contenido'), error: 'El archivo no tiene ninguna fila con datos.' };
  if (hojas.length === 1) return leerCsv(hojas[0].texto, opciones);
  const lecturas = hojas.map((h) => ({ h, l: leerCsv(h.texto) }));
  const conProductos = lecturas.filter((x) => !x.l.error && x.l.filas.length > 0);
  if (conProductos.length === 0) return { ...lecturas[0].l, hojas: [], hojasOmitidas: hojas.map((h) => h.nombre) };
  // Si alguna hoja trae precios, las que casi no traen (notas, instrucciones) no son listas de productos
  const proporcion = (l: LecturaCsv) => l.filas.filter((f) => f.precio !== undefined).length / l.filas.length;
  const hayPrecios = conProductos.some((x) => proporcion(x.l) >= 0.5);
  const usadas = hayPrecios ? conProductos.filter((x) => proporcion(x.l) >= 0.3) : conProductos;
  if (usadas.length === 1) {
    const u = usadas[0];
    return { ...u.l, hojas: hojas.length > 1 ? [u.h.nombre] : [], hojasOmitidas: hojas.filter((h) => h !== u.h).map((h) => h.nombre) };
  }

  const res = lecturaVacia(usadas[0].l.modo);
  res.conEncabezado = usadas.every((x) => x.l.conEncabezado);
  const vistos = new Set<string>();
  for (const { h, l } of usadas) {
    const deLaHoja = leerCategoria(h.nombre).id;
    for (const f of l.filas) {
      if (res.filas.length >= MAX_FILAS) {
        res.cortado = true;
        break;
      }
      const clave = claveDeNombre(f.nombre);
      if (vistos.has(clave)) {
        res.repetidasEnArchivo += 1;
        continue;
      }
      vistos.add(clave);
      res.filas.push({ ...f, hoja: h.nombre, ...(f.categoria === undefined && deLaHoja ? { categoria: deLaHoja } : {}) });
    }
    res.problemas.push(...l.problemas.map((p) => ({ ...p, hoja: h.nombre })));
    res.avisos.push(...l.avisos.map((p) => ({ ...p, hoja: h.nombre })));
    res.repetidasEnArchivo += l.repetidasEnArchivo;
    res.cortado = res.cortado || l.cortado;
    res.ignoradas += l.ignoradas;
    for (const s of l.secciones) if (!res.secciones.includes(s)) res.secciones.push(s);
  }
  res.hojas = usadas.map((x) => x.h.nombre);
  res.hojasOmitidas = hojas.filter((h) => !usadas.some((x) => x.h === h)).map((h) => h.nombre);
  return res;
}

/** Lo que la pantalla le cuenta a la persona de cómo se leyó su lista, en frases cortas. */
export function comoSeLeyo(l: LecturaCsv): string[] {
  const frases: string[] = [];
  if (l.hojas.length > 1) frases.push(`Usé ${l.hojas.length} hojas del libro: ${l.hojas.slice(0, 4).join(', ')}${l.hojas.length > 4 ? '…' : ''}.`);
  else if (l.hojasOmitidas.length > 0) frases.push(`Leí la hoja «${l.hojas[0] ?? ''}»; dejé fuera ${l.hojasOmitidas.slice(0, 3).map((h) => `«${h}»`).join(', ')}.`);
  if (l.modo === 'lineas') {
    frases.push('Cada renglón es un producto; el precio lo busqué al final o después de «$», de un guion o de dos puntos.');
  } else if (l.hojas.length <= 1 || l.hojasOmitidas.length > 0) {
    const de = (c: ColumnaLeida) => {
      const donde = c.titulo.startsWith('Columna ') ? c.titulo : `«${c.titulo}»`;
      return c.adivinada ? `${donde}, que adiviné (trae ${c.ejemplos.join(', ')}…)` : donde;
    };
    const nombre = l.columnasLeidas.find((c) => c.campo === 'nombre');
    const precio = l.columnasLeidas.find((c) => c.campo === 'precio');
    if (nombre) frases.push(`Nombres: ${de(nombre)}.`);
    frases.push(precio ? `Precios: ${de(precio)}.` : 'No vi una columna de precios; los productos se agregan sin precio.');
    const otras = l.columnasLeidas.filter((c) => c.campo !== 'nombre' && c.campo !== 'precio');
    const nombres: Record<Campo, string> = { nombre: 'Nombres', precio: 'Precios', unidad: 'Unidad', categoria: 'Categoría', hay: 'Hay o no hay' };
    if (otras.length > 0) frases.push(otras.map((c) => `${nombres[c.campo]}: ${de(c)}`).join('. ') + '.');
  }
  if (l.secciones.length > 0) frases.push(`Usé como categoría los títulos: ${l.secciones.slice(0, 4).join(', ')}${l.secciones.length > 4 ? '…' : ''}.`);
  if (l.ignoradas > 0) frases.push(l.ignoradas === 1 ? 'Salté 1 fila que no era un producto (un título, una nota o un total).' : `Salté ${l.ignoradas} filas que no eran productos (títulos, notas o totales).`);
  return frases;
}

/* ───────────────────────── 6. Nuevos o ya los tengo ───────────────────────── */

export interface Existente {
  id: string;
  nombre: string;
  precio?: number;
  disponible: boolean;
}

export interface CambioPlaneado {
  id: string;
  nombre: string;
  precioAntes?: number;
  /** Solo si el archivo trae otro precio. */
  precioDespues?: number;
  /** Solo si el archivo dice otra cosa que lo que hay ahora. */
  disponibleDespues?: boolean;
}

export interface Reparto {
  /** Productos que todavía no tiene. */
  nuevas: FilaCsv[];
  /** Productos que ya tiene y en los que el archivo trae otro precio o dice que hay o no. */
  cambios: CambioPlaneado[];
  /** Productos que ya tiene y no cambian en nada. */
  iguales: number;
}

/** Separa lo leído entre productos nuevos y productos que el comerciante ya tiene (por el nombre, sin fijarse en acentos). */
export function repartirFilas(filas: FilaCsv[], existentes: Existente[]): Reparto {
  const porClave = new Map<string, Existente>();
  for (const e of existentes) porClave.set(claveDeNombre(e.nombre), e);
  const nuevas: FilaCsv[] = [];
  const cambios: CambioPlaneado[] = [];
  let iguales = 0;
  for (const f of filas) {
    const e = porClave.get(claveDeNombre(f.nombre));
    if (!e) {
      nuevas.push(f);
      continue;
    }
    const c: CambioPlaneado = { id: e.id, nombre: e.nombre, ...(e.precio !== undefined ? { precioAntes: e.precio } : {}) };
    let cambia = false;
    if (f.precio !== undefined && f.precio !== e.precio) {
      c.precioDespues = f.precio;
      cambia = true;
    }
    if (f.disponible !== undefined && f.disponible !== e.disponible) {
      c.disponibleDespues = f.disponible;
      cambia = true;
    }
    if (cambia) cambios.push(c);
    else iguales += 1;
  }
  return { nuevas, cambios, iguales };
}

/** Los cambios en el formato que recibe `actualizarProductosLote`. */
export const comoCambios = (cambios: CambioPlaneado[]): CambioDeProducto[] =>
  cambios.map((c) => ({
    id: c.id,
    ...(c.precioDespues !== undefined ? { precio: c.precioDespues } : {}),
    ...(c.disponibleDespues !== undefined ? { disponible: c.disponibleDespues } : {}),
  }));

/* ───────────────────────── 7. Escribir el archivo ───────────────────────── */

/** Una celda lista para un CSV: entre comillas si lleva coma, comillas o saltos de línea; y sin que Excel la tome por fórmula. */
function celdaCsv(valor: string, texto = true): string {
  let v = valor.replace(/\r?\n|\r/g, ' ');
  if (texto && /^[=+\-@\t]/.test(v)) v = `'${v}`;
  return /[",;\t\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

const ENCABEZADO = 'nombre,precio,unidad,categoria,hay';

export interface ProductoParaCsv {
  nombre: string;
  precio?: number;
  unidad: string;
  /** El nombre de la categoría tal como se lee («Frutas», «Pan»…). */
  categoria: string;
  disponible: boolean;
}

/** Los productos en CSV (con comas y saltos de línea de Windows, que es lo que abre Excel sin sorpresas). */
export function productosACsv(productos: ProductoParaCsv[]): string {
  const filas = productos.map((p) =>
    [celdaCsv(p.nombre), p.precio === undefined ? '' : String(Number(p.precio.toFixed(2))), celdaCsv(p.unidad), celdaCsv(p.categoria), p.disponible ? 'sí' : 'no'].join(','),
  );
  return [ENCABEZADO, ...filas].join('\r\n') + '\r\n';
}

/** Un archivo de ejemplo para llenar en Excel o Google Sheets. */
export function plantillaCsv(): string {
  return productosACsv([
    { nombre: 'Jitomate saladet', precio: 28, unidad: 'kg', categoria: 'Verduras', disponible: true },
    { nombre: 'Aguacate hass', precio: 65, unidad: 'kg', categoria: 'Frutas', disponible: true },
    { nombre: 'Leche entera 1 litro', precio: 27.5, unidad: 'pieza', categoria: 'Lácteos y huevo', disponible: true },
    { nombre: 'Tortillas de maíz', precio: 24, unidad: 'kg', categoria: 'Tortillas y masa', disponible: true },
    { nombre: 'Refresco de cola 600 ml', precio: 18, unidad: 'pieza', categoria: 'Bebidas', disponible: false },
  ]);
}
