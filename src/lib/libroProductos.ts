import { strFromU8, unzipSync, type Unzipped } from 'fflate';
import { decodificarArchivo } from './csvProductos';

/**
 * Leer la lista de productos de más tipos de archivo: Excel (.xlsx), LibreOffice (.ods), y los de texto (.csv, .tsv, .txt).
 * Un libro de Excel u OpenOffice es un zip con archivos XML; aquí se abre, se toma la PRIMERA hoja y se convierte a texto con
 * comas (CSV), que luego lee `leerCsv` igual que cualquier otro archivo. No importa nada de react-native: se puede probar con node.
 * Autor: José David Pérez Miguel
 */

export type LecturaDeLista =
  | { ok: true; texto: string; de: 'xlsx' | 'ods' | 'texto' }
  | { ok: false; motivo: 'xls' | 'vacio' | 'binario' | 'ilegible' };

/** Lo máximo que se lee de una hoja (filas y columnas): una lista de productos no necesita más. */
const MAX_FILAS_HOJA = 5000;
const MAX_COLUMNAS = 30;
/** Lo más que puede pesar un archivo ya descomprimido (por seguridad: un zip pequeño puede esconder uno enorme). */
const MAX_DESCOMPRIMIDO = 12_000_000;

const esZip = (b: Uint8Array) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
const esXlsAntiguo = (b: Uint8Array) => b.length > 4 && b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;

/* ───────── pedacitos de XML (sin DOM: en el teléfono no existe) ───────── */

function entidades(t: string): string {
  return t
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h: string) => safeChar(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => safeChar(parseInt(d, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}
function safeChar(n: number): string {
  try {
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  } catch {
    return '';
  }
}
const sinEtiquetas = (t: string) => entidades(t.replace(/<[^>]*>/g, ''));
/** El valor de un atributo de una etiqueta («r="B2"» → «B2»). */
function atributo(etiqueta: string, nombre: string): string | undefined {
  const m = new RegExp(`(?:^|[\\s])${nombre.replace(':', '\\:')}="([^"]*)"`).exec(etiqueta);
  return m ? entidades(m[1]) : undefined;
}

/** «B» → 1, «AA» → 26 (columna de la hoja, empezando en 0). */
function columnaDe(ref: string): number {
  const letras = /^[A-Za-z]+/.exec(ref)?.[0].toUpperCase() ?? '';
  let n = 0;
  for (const ch of letras) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Una celda de texto para CSV: entre comillas si lleva coma, comilla o salto de línea. */
function celdaCsv(v: string): string {
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}
function aCsv(filas: string[][]): string {
  // Se quitan las filas vacías del final y las columnas vacías de la derecha
  while (filas.length && filas[filas.length - 1].every((c) => !c.trim())) filas.pop();
  const ancho = filas.reduce((m, f) => {
    let w = f.length;
    while (w > 0 && !f[w - 1].trim()) w -= 1;
    return Math.max(m, w);
  }, 0);
  return filas.map((f) => Array.from({ length: ancho }, (_, i) => celdaCsv((f[i] ?? '').trim())).join(',')).join('\n');
}

/* ───────── Excel (.xlsx) ───────── */

function abrirZip(b: Uint8Array, quiero: (nombre: string) => boolean): Unzipped | null {
  let total = 0;
  try {
    return unzipSync(b, {
      filter: (f) => {
        if (!quiero(f.name)) return false;
        total += f.originalSize;
        return total <= MAX_DESCOMPRIMIDO;
      },
    });
  } catch {
    return null;
  }
}

function textoDe(z: Unzipped, nombre: string): string | undefined {
  const f = z[nombre];
  return f ? strFromU8(f) : undefined;
}

function textosCompartidos(xml: string | undefined): string[] {
  if (!xml) return [];
  const res: string[] = [];
  for (const m of xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    const sinFonetica = m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
    let t = '';
    for (const x of sinFonetica.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) t += x[1];
    res.push(entidades(t));
  }
  return res;
}

/** Cuál es el archivo de la primera hoja del libro. */
function primeraHojaXlsx(z: Unzipped): string | undefined {
  const libro = textoDe(z, 'xl/workbook.xml');
  const rels = textoDe(z, 'xl/_rels/workbook.xml.rels');
  if (libro && rels) {
    const hoja = /<sheet\b[^>]*>/.exec(libro)?.[0];
    const rid = hoja ? (atributo(hoja, 'r:id') ?? atributo(hoja, 'id')) : undefined;
    if (rid) {
      for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
        if (atributo(m[0], 'Id') === rid) {
          const destino = atributo(m[0], 'Target');
          if (destino) {
            const ruta = destino.startsWith('/') ? destino.slice(1) : `xl/${destino.replace(/^\.\//, '')}`;
            if (z[ruta]) return ruta;
          }
        }
      }
    }
  }
  return Object.keys(z)
    .filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n))
    .sort()[0];
}

function leerXlsx(b: Uint8Array): string | null {
  const z = abrirZip(b, (n) => n === 'xl/workbook.xml' || n === 'xl/_rels/workbook.xml.rels' || n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/[^/]+\.xml$/.test(n));
  if (!z) return null;
  const rutaHoja = primeraHojaXlsx(z);
  const hoja = rutaHoja ? textoDe(z, rutaHoja) : undefined;
  if (!hoja) return null;
  const compartidos = textosCompartidos(textoDe(z, 'xl/sharedStrings.xml'));
  const filas: string[][] = [];
  let siguiente = 0;
  for (const fila of hoja.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const numero = Number.parseInt(atributo(fila[1], 'r') ?? '', 10);
    const idx = Number.isFinite(numero) && numero > 0 ? numero - 1 : siguiente;
    siguiente = idx + 1;
    if (idx >= MAX_FILAS_HOJA) break;
    const celdas: string[] = [];
    let sigCol = 0;
    for (const c of (fila[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = atributo(c[1], 'r');
      const col = ref ? columnaDe(ref) : sigCol;
      sigCol = col + 1;
      if (col < 0 || col >= MAX_COLUMNAS) continue;
      const tipo = atributo(c[1], 't');
      const cuerpo = c[2] ?? '';
      let valor = '';
      if (tipo === 'inlineStr') valor = sinEtiquetas(/<is\b[^>]*>([\s\S]*?)<\/is>/.exec(cuerpo)?.[1] ?? '');
      else {
        const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(cuerpo)?.[1];
        if (v !== undefined) valor = tipo === 's' ? (compartidos[Number.parseInt(v, 10)] ?? '') : tipo === 'b' ? (v.trim() === '1' ? 'sí' : 'no') : tipo === 'e' ? '' : entidades(v);
      }
      celdas[col] = valor;
    }
    while (filas.length < idx) filas.push([]);
    filas[idx] = Array.from(celdas, (x) => x ?? '');
  }
  return aCsv(filas);
}

/* ───────── LibreOffice (.ods) ───────── */

function leerOds(b: Uint8Array): string | null {
  const z = abrirZip(b, (n) => n === 'content.xml');
  const xml = z ? textoDe(z, 'content.xml') : undefined;
  if (!xml) return null;
  const tabla = /<table:table\b[^>]*>([\s\S]*?)<\/table:table>/.exec(xml)?.[1];
  if (!tabla) return null;
  const filas: string[][] = [];
  for (const fila of tabla.matchAll(/<table:table-row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-row>)/g)) {
    const veces = Math.min(Number.parseInt(atributo(fila[1], 'table:number-rows-repeated') ?? '1', 10) || 1, 200);
    const celdas: string[] = [];
    for (const c of (fila[2] ?? '').matchAll(/<table:(?:covered-)?table-cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:(?:covered-)?table-cell>)/g)) {
      const repite = Math.min(Number.parseInt(atributo(c[1], 'table:number-columns-repeated') ?? '1', 10) || 1, MAX_COLUMNAS);
      const numerico = atributo(c[1], 'office:value');
      const texto = (c[2] ?? '').match(/<text:p\b[^>]*>[\s\S]*?<\/text:p>/g)?.map(sinEtiquetas).join('\n') ?? '';
      const valor = numerico !== undefined && atributo(c[1], 'office:value-type') !== 'string' ? numerico : texto;
      for (let i = 0; i < repite && celdas.length < MAX_COLUMNAS; i++) celdas.push(valor);
    }
    const vacia = celdas.every((x) => !x.trim());
    for (let i = 0; i < veces && filas.length < MAX_FILAS_HOJA; i++) {
      // Las filas vacías repetidas del final de la hoja (LibreOffice pone miles) no se copian
      if (vacia && veces > 1) break;
      filas.push(celdas);
    }
  }
  return aCsv(filas);
}

/* ───────── lo que usa la pantalla ───────── */

/** De los bytes de un archivo, la lista de productos como texto: Excel (.xlsx), LibreOffice (.ods) o texto (.csv, .tsv, .txt). */
export function archivoALista(b: Uint8Array): LecturaDeLista {
  if (b.length === 0) return { ok: false, motivo: 'vacio' };
  if (esZip(b)) {
    const xlsx = leerXlsx(b);
    const texto = xlsx ?? leerOds(b);
    if (texto === null) return { ok: false, motivo: 'ilegible' };
    if (!texto.trim()) return { ok: false, motivo: 'vacio' };
    return { ok: true, texto, de: xlsx !== null ? 'xlsx' : 'ods' };
  }
  if (esXlsAntiguo(b)) return { ok: false, motivo: 'xls' };
  const d = decodificarArchivo(b);
  if (!d.ok) return { ok: false, motivo: d.motivo === 'excel' ? 'xls' : d.motivo };
  return { ok: true, texto: d.texto, de: 'texto' };
}
