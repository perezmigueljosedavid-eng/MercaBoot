/**
 * Pruebas de la versión «sin voz»: lo que ya no debe estar (voz, textos de una sola comunidad, iconos de productos),
 * «algo barato» (no es un producto) y la lectura de listas en Excel, LibreOffice y texto.
 * Se corren con:  npm test   (Node 22.18 o más nuevo).
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { register } from 'node:module';
import { test } from 'node:test';
import { strToU8, zipSync } from 'fflate';

// La app importa sin extensión («./texto»); este ayudante deja que Node lo entienda (debe registrarse antes de importar la app)
register('./ayuda/extension-ts.mjs', import.meta.url);
const { terminoDeAlerta } = await import('../src/ia/alertas.ts');
const { intencionDeBusqueda, soloDescribe } = await import('../src/ia/intencion.ts');
const { demandaSinAtender } = await import('../src/ia/resumen.ts');
const { leerCsv } = await import('../src/lib/csvProductos.ts');
const { archivoALista } = await import('../src/lib/libroProductos.ts');

function archivos(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : [p];
  });
}
const codigo = archivos('src').filter((p) => /\.(ts|tsx)$/.test(p));

/* ───────── lo que ya no debe estar ───────── */

test('la app ya no usa voz', () => {
  assert.equal(existsSync('src/lib/voz.ts'), false);
  const paquete = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.equal(paquete.dependencies['expo-speech'], undefined);
  for (const p of codigo) assert.doesNotMatch(readFileSync(p, 'utf8'), /expo-speech|hablarBoti|callarBoti/, p);
});

test('la app no está atada a una sola comunidad', () => {
  for (const p of [...codigo, 'LEEME.md', 'supabase/functions/receta-ia/logica.ts', 'supabase/functions/foto-a-productos/logica.ts']) {
    assert.doesNotMatch(readFileSync(p, 'utf8'), /San Francisco Javier|Xoxocotl/i, p);
  }
});

test('los productos sin foto no llevan icono ni ilustración', () => {
  assert.equal(existsSync('src/data/emojis.ts'), false);
  const foto = readFileSync('src/ui/FotoProducto.tsx', 'utf8');
  assert.doesNotMatch(foto, /emoji/i);
  assert.match(foto, /return null;/);
  assert.doesNotMatch(readFileSync('src/app/catalogo.tsx', 'utf8'), /sec\.emoji/);
});

/* ───────── «algo barato» no es un producto ───────── */

test('«algo barato» solo dice cómo se quiere ver', () => {
  for (const t of ['algo barato', 'Quiero algo barato', 'lo más barato', 'algo económico', 'barato', 'lo más cerca', 'tiendas cercanas']) {
    assert.equal(soloDescribe(t), true, t);
    assert.equal(intencionDeBusqueda(t).producto, '', t);
  }
  assert.equal(intencionDeBusqueda('algo barato').orden, 'precio');
  assert.equal(intencionDeBusqueda('lo más cerca').orden, 'cerca');
  assert.equal(intencionDeBusqueda('tiendas mejor calificadas').orden, 'estrellas');
});

test('un producto con «barato» se busca por el producto', () => {
  assert.deepEqual(intencionDeBusqueda('pollo barato'), { orden: 'precio', producto: 'pollo' });
  assert.deepEqual(intencionDeBusqueda('tortillas baratas'), { orden: 'precio', producto: 'tortillas' });
  // sin palabras que describan, el texto queda igual
  assert.deepEqual(intencionDeBusqueda('pan de yema'), { producto: 'pan de yema' });
  assert.deepEqual(intencionDeBusqueda('Aguacate'), { producto: 'Aguacate' });
});

test('«algo barato» no se espera ni se cuenta como lo que nadie tiene', () => {
  assert.equal(terminoDeAlerta('algo barato'), null);
  assert.equal(terminoDeAlerta('quiero algo barato'), null);
  assert.equal(terminoDeAlerta('pollo barato'), 'pollo');
  assert.equal(terminoDeAlerta('Aguacate'), 'aguacate');
  assert.equal(terminoDeAlerta('pan de yema'), 'pan de yema');
});

test('al comerciante no le sale «algo barato» entre lo que buscan los vecinos', () => {
  const productos = [{ id: 'p1', negocioId: 'n1', nombre: 'Huevo', disponible: true, actualizado: 0 }];
  const busquedas = [
    { termino: 'algo barato', veces: 9 },
    { termino: 'caviar', veces: 2 },
  ];
  const d = demandaSinAtender(busquedas, productos, 'n1');
  assert.deepEqual(d.map((x) => x.termino), ['caviar']);
});

/* ───────── lista de productos en más formatos ───────── */

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function xlsx() {
  return zipSync({
    'xl/workbook.xml': strToU8(`${XML}<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Productos" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`${XML}<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>`),
    'xl/sharedStrings.xml': strToU8(`${XML}<sst><si><t>Nombre</t></si><si><t>Precio</t></si><si><t>Tortillas</t></si><si><r><t>Pollo </t></r><r><t>entero</t></r></si><si><t>Pan &amp; café, dulce</t></si></sst>`),
    'xl/worksheets/sheet1.xml': strToU8(
      `${XML}<worksheet><sheetData>` +
        '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>' +
        '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>22.5</v></c></row>' +
        '<row r="3"><c r="A3" t="s"><v>3</v></c><c r="B3"><v>95</v></c></row>' +
        '<row r="5"><c r="A5" t="s"><v>4</v></c><c r="C5" t="inlineStr"><is><t>kilo</t></is></c></row>' +
        '</sheetData></worksheet>',
    ),
  });
}
function ods() {
  return zipSync({
    mimetype: strToU8('application/vnd.oasis.opendocument.spreadsheet'),
    'content.xml': strToU8(
      `${XML}<office:document-content><office:body><office:spreadsheet><table:table table:name="Hoja1">` +
        '<table:table-row><table:table-cell office:value-type="string"><text:p>Nombre</text:p></table:table-cell><table:table-cell office:value-type="string"><text:p>Precio</text:p></table:table-cell></table:table-row>' +
        '<table:table-row><table:table-cell office:value-type="string"><text:p>Frijol negro</text:p></table:table-cell><table:table-cell office:value-type="float" office:value="38.5"><text:p>$38.50</text:p></table:table-cell></table:table-row>' +
        '<table:table-row table:number-rows-repeated="1000"><table:table-cell table:number-columns-repeated="2"/></table:table-row>' +
        '</table:table></office:spreadsheet></office:body></office:document-content>',
    ),
  });
}

test('lee un libro de Excel (.xlsx): textos compartidos, números, texto en línea y filas vacías', () => {
  const r = archivoALista(xlsx());
  assert.equal(r.ok, true);
  assert.equal(r.de, 'xlsx');
  assert.equal(r.texto, 'Nombre,Precio,\nTortillas,22.5,\nPollo entero,95,\n,,\n"Pan & café, dulce",,kilo');
});

test('lo que sale de un .xlsx lo entiende el lector de listas', () => {
  const r = archivoALista(xlsx());
  const l = leerCsv(r.texto);
  assert.equal(l.error, undefined);
  const nombres = l.filas.map((f) => f.nombre);
  assert.deepEqual(nombres, ['Tortillas', 'Pollo entero', 'Pan & café, dulce']);
  assert.equal(l.filas[0].precio, 22.5);
  assert.equal(l.filas[1].precio, 95);
});

test('lee un archivo de LibreOffice (.ods) y no se llena de filas vacías repetidas', () => {
  const r = archivoALista(ods());
  assert.equal(r.ok, true);
  assert.equal(r.de, 'ods');
  assert.equal(r.texto, 'Nombre,Precio\nFrijol negro,38.5');
});

test('sigue leyendo CSV, punto y coma y tabuladores', () => {
  for (const [texto, sep] of [['Nombre,Precio\nHuevo,3.5\n', ','], ['Nombre;Precio\nHuevo;3,5\n', ';'], ['Nombre\tPrecio\nHuevo\t3.5\n', '\t']]) {
    const r = archivoALista(new TextEncoder().encode(texto));
    assert.equal(r.ok, true, sep);
    assert.equal(r.de, 'texto');
    const l = leerCsv(r.texto);
    assert.equal(l.filas[0].nombre, 'Huevo', sep);
  }
});

test('avisa con claridad lo que no puede leer', () => {
  assert.deepEqual(archivoALista(new Uint8Array()), { ok: false, motivo: 'vacio' });
  assert.deepEqual(archivoALista(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0])), { ok: false, motivo: 'xls' });
  assert.deepEqual(archivoALista(zipSync({ 'otra-cosa.txt': strToU8('hola') })), { ok: false, motivo: 'ilegible' });
  assert.equal(archivoALista(Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0, 0, 0, 0, 0, 0])).ok, false);
});
