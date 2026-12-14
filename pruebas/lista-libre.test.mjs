/**
 * Pruebas de «Subir mis productos» sin pedir un formato exacto (src/lib/csvProductos.ts y src/lib/libroProductos.ts):
 * que la lista se lea con o sin títulos, con otros nombres de columna, en cualquier orden, con títulos de sección, con totales y
 * notas, como texto suelto («Tomate $25 kg») y en libros de Excel con varias hojas; que lo que la persona corrija mande; y que la
 * pantalla le explique cómo se leyó. Se corren con:  npm test.
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';
import { strToU8, zipSync } from 'fflate';

register('./ayuda/extension-ts.mjs', import.meta.url);
const K = await import('../src/lib/csvProductos.ts');
const L = await import('../src/lib/libroProductos.ts');

const leer = (ruta) => readFileSync(new URL('../' + ruta, import.meta.url), 'utf8');
const resumen = (l) => l.filas.map((f) => [f.nombre, f.precio, f.unidad, f.categoria].filter((x) => x !== undefined));

/* ───────── con títulos, pero no los de Mercaboot ───────── */

test('entiende títulos que no son los de Mercaboot («Artículo», «P.U.», «Precio público», «Existencia»)', () => {
  const a = K.leerCsv('Artículo\tP.U.\nManzana\t30\nPera\t28\n');
  assert.deepEqual(resumen(a), [['Manzana', 30], ['Pera', 28]]);
  assert.equal(a.modo, 'encabezados');

  const b = K.leerCsv('Código\tDescripción\tExistencia\tCosto\tPrecio público\n7501055300075\tCoca Cola 600 ml\t12\t12\t18\n7501000111206\tSabritas 45 g\t0\t10.5\t17\n');
  assert.deepEqual(b.filas.map((f) => [f.nombre, f.precio, f.disponible]), [['Coca Cola 600 ml', 18, true], ['Sabritas 45 g', 17, false]]);
});

test('el «Costo» solo se toma como precio si no hay otra columna de precio (y «costo de compra» nunca)', () => {
  assert.deepEqual(resumen(K.leerCsv('Producto,Costo\nTomate,25\nCebolla,18\n')), [['Tomate', 25], ['Cebolla', 18]]);
  assert.deepEqual(resumen(K.leerCsv('Producto,Costo,Precio\nTomate,20,25\nCebolla,15,18\n')), [['Tomate', 25], ['Cebolla', 18]]);
  assert.deepEqual(resumen(K.leerCsv('Producto,Costo de compra,Precio de venta\nTomate,20,25\n')), [['Tomate', 25]]);
});

test('títulos que no dicen cuál es el nombre («Fruta | Precio»): el nombre se saca de lo que trae', () => {
  const l = K.leerCsv('Fruta,Precio\nManzana,30\nPera,28\n');
  assert.equal(l.error, undefined);
  assert.deepEqual(resumen(l), [['Manzana', 30], ['Pera', 28]]);
  assert.equal(l.columnasLeidas.find((c) => c.campo === 'nombre').adivinada, true);
});

test('«Cantidad» con números es si hay; «Cantidad» con «500 g» es la unidad', () => {
  const a = K.leerCsv('Producto,Cantidad,Precio\nTomate,10,25\nCebolla,0,18\n');
  assert.deepEqual(a.filas.map((f) => [f.nombre, f.precio, f.disponible]), [['Tomate', 25, true], ['Cebolla', 18, false]]);
  const b = K.leerCsv('Producto,Cantidad,Precio\nTomate,500 g,25\nCebolla,1 kg,18\nAguacate,1 kg,65\n');
  assert.deepEqual(b.filas.map((f) => [f.nombre, f.precio, f.unidad]), [['Tomate', 25, 'medio kilo'], ['Cebolla', 18, 'kg'], ['Aguacate', 65, 'kg']]);
});

test('sigue entendiendo el formato de Mercaboot, el de comas, el de punto y coma, el BOM y «sep=»', () => {
  const a = K.leerCsv(K.plantillaCsv());
  assert.equal(a.filas.length, 5);
  assert.equal(a.filas[2].nombre, 'Leche entera 1 litro');
  assert.equal(a.filas[2].precio, 27.5);
  assert.equal(a.filas[4].disponible, false);
  assert.equal(a.modo, 'encabezados');
  assert.ok(a.columnasLeidas.every((c) => !c.adivinada));
  assert.deepEqual(resumen(K.leerCsv('Producto;Precio\nCarne de res;1.250,50\nPollo;95,5\n')), [['Carne de res', 1250.5], ['Pollo', 95.5]]);
  const sep = K.leerCsv('﻿sep=;\nNombre;Precio\nHuevo;3,5\n');
  assert.deepEqual(resumen(sep), [['Huevo', 3.5]]);
  assert.equal(sep.filas[0].linea, 3);
});

/* ───────── sin títulos: se adivina por lo que trae cada columna ───────── */

test('sin títulos: nombre y precio por lo que traen', () => {
  const l = K.leerCsv('Tomate,25\nCebolla,18\nAguacate,65\n');
  assert.deepEqual(resumen(l), [['Tomate', 25], ['Cebolla', 18], ['Aguacate', 65]]);
  assert.equal(l.modo, 'contenido');
});

test('sin títulos y en otro orden: precio primero, unidad, categoría y hay por lo que traen', () => {
  const l = K.leerCsv('Manzana\t30\tkg\tFrutas\nPera\t28\tkg\tFrutas\nPollo\t95\tkg\tAves\nJitomate\t22\tkg\tVerduras\n');
  assert.deepEqual(l.filas.map((f) => [f.nombre, f.precio, f.unidad, f.categoria]), [
    ['Manzana', 30, 'kg', 'fruta'],
    ['Pera', 28, 'kg', 'fruta'],
    ['Pollo', 95, 'kg', 'ave'],
    ['Jitomate', 22, 'kg', 'verdura'],
  ]);
  const h = K.leerCsv('Tomate,sí,25\nCebolla,no,18\nAguacate,sí,65\n');
  assert.deepEqual(h.filas.map((f) => [f.nombre, f.precio, f.disponible]), [['Tomate', 25, true], ['Cebolla', 18, false], ['Aguacate', 65, true]]);
});

test('los códigos de barras, los folios y los números de fila no se toman por nombre ni por precio', () => {
  const l = K.leerCsv('1001\t7501055300075\tCoca Cola 600 ml\t18.00\n1002\t7501000111206\tSabritas 45 g\t17.50\n1003\t7501000111999\tGalletas Marias\t22.00\n1004\t7501000112000\tLeche 1 L\t27.50\n');
  assert.deepEqual(resumen(l), [['Coca Cola 600 ml', 18], ['Sabritas 45 g', 17.5], ['Galletas Marias', 22], ['Leche 1 L', 27.5]]);
});

test('una columna de categorías conocidas no le gana al nombre, y una de nombres como «Pollo» o «Pan» tampoco se vuelve categoría', () => {
  const a = K.leerCsv('Tomate\tVerduras\nPera\tFrutas\nPollo entero\tAves\n');
  assert.deepEqual(a.filas.map((f) => [f.nombre, f.categoria]), [['Tomate', 'verdura'], ['Pera', 'fruta'], ['Pollo entero', 'ave']]);
  const b = K.leerCsv('Pollo\t95\nPan\t3\nQueso\t180\nHuevos\t50\nTomate\t25\n');
  assert.deepEqual(b.filas.map((f) => [f.nombre, f.precio]), [['Pollo', 95], ['Pan', 3], ['Queso', 180], ['Huevos', 50], ['Tomate', 25]]);
  assert.ok(b.filas.every((f) => f.categoria === undefined));
});

test('si la primera fila es de títulos que no reconoce, la salta', () => {
  const l = K.leerCsv('Cosa\tCuesta\nManzana\t30\nPera\t28\nUva\t60\n');
  assert.deepEqual(resumen(l), [['Manzana', 30], ['Pera', 28], ['Uva', 60]]);
});

test('productos sin precio, todo en mayúsculas, precios raros: nada se pierde ni se inventa', () => {
  assert.deepEqual(resumen(K.leerCsv('Nombre,Precio\nQuesillo,\nTomate,22\n')), [['Quesillo'], ['Tomate', 22]]);
  assert.deepEqual(resumen(K.leerCsv('TOMATE,25\nCEBOLLA,18\nQUESILLO,\nAGUACATE,65\n')), [['TOMATE', 25], ['CEBOLLA', 18], ['QUESILLO'], ['AGUACATE', 65]]);
  const r = K.leerCsv('Nombre,Precio\nTomate,consultar\nCebolla,18\n');
  assert.deepEqual(resumen(r), [['Tomate'], ['Cebolla', 18]]);
  assert.equal(r.avisos.length, 1);
  assert.equal(K.leerCsv('12345\n67890\n').filas.length, 0);
  assert.ok(K.leerCsv('').error);
});

/* ───────── títulos de sección, totales y notas ───────── */

test('los títulos de sección dan la categoría a lo que sigue; el título de la hoja y el total se saltan', () => {
  const l = K.leerCsv('LISTA DE PRECIOS 2026\nVERDURAS\nTomate,25\nCebolla,18\nFRUTAS\nManzana,30\nPera,28\nTOTAL,101\n');
  assert.deepEqual(l.filas.map((f) => [f.nombre, f.precio, f.categoria]), [
    ['Tomate', 25, 'verdura'],
    ['Cebolla', 18, 'verdura'],
    ['Manzana', 30, 'fruta'],
    ['Pera', 28, 'fruta'],
  ]);
  assert.deepEqual(l.secciones, ['VERDURAS', 'FRUTAS']);
  assert.equal(l.ignoradas, 4);
  assert.equal(l.problemas.length, 0);
});

test('un título repetido (otra hoja o página pegada) y una fila de «Total» no son productos', () => {
  const l = K.leerCsv('Nombre,Precio\nTomate,25\nNombre,Precio\nCebolla,18\nTotal,43\n');
  assert.deepEqual(resumen(l), [['Tomate', 25], ['Cebolla', 18]]);
  assert.equal(l.ignoradas, 2);
});

test('títulos antes del encabezado («Abarrotes Don Pepe», «Lista de precios») no estorban', () => {
  const l = K.leerCsv('Abarrotes Don Pepe,,\nLista de precios,,\nProducto,Precio,Unidad\nFrijol,38.5,kg\nArroz,28,kg\n');
  assert.deepEqual(resumen(l), [['Frijol', 38.5, 'kg'], ['Arroz', 28, 'kg']]);
});

test('un producto sin precio en una lista con precios no se confunde con un título (salvo «Frutas:»)', () => {
  const l = K.leerCsv('Producto,Precio\nVerduras:,\nTomate,25\nQuesillo,\nCebolla,18\n');
  assert.deepEqual(l.filas.map((f) => [f.nombre, f.precio, f.categoria]), [['Tomate', 25, 'verdura'], ['Quesillo', undefined, 'verdura'], ['Cebolla', 18, 'verdura']]);
});

/* ───────── texto suelto: un producto por renglón ───────── */

test('texto suelto: «Tomate $25 kg», «$18/kg», «$65 el kilo», viñetas', () => {
  const l = K.leerCsv('Tomate $25 kg\nCebolla $18/kg\nAguacate Hass $65 el kilo\n- Limón $30 kg\n');
  assert.equal(l.modo, 'lineas');
  assert.deepEqual(l.filas.map((f) => [f.nombre, f.precio, f.unidad]), [['Tomate', 25, 'kg'], ['Cebolla', 18, 'kg'], ['Aguacate Hass', 65, 'kg'], ['Limón', 30, 'kg']]);
  const p = K.leerCsv('Jitomate $28 por kilo\nCebolla $18 x kg\nHuevo $3 c/u\n');
  assert.deepEqual(p.filas.map((f) => [f.nombre, f.precio, f.unidad]), [['Jitomate', 28, 'kg'], ['Cebolla', 18, 'kg'], ['Huevo', 3, 'pieza']]);
});

test('texto suelto: con guion, dos puntos, puntos suspensivos, «pesos», numeración', () => {
  assert.deepEqual(resumen(K.leerCsv('Tomate - 25\nCebolla - 18\nAguacate - 65\nPapa - 22\n')), [['Tomate', 25], ['Cebolla', 18], ['Aguacate', 65], ['Papa', 22]]);
  assert.deepEqual(resumen(K.leerCsv('Tomate: $25\nCoca-Cola 600 ml: $18\nPan de yema: $8\n')), [['Tomate', 25], ['Coca-Cola 600 ml', 18], ['Pan de yema', 8]]);
  assert.deepEqual(resumen(K.leerCsv('Tomate ........ 25\nCebolla ........ 18\nPapa ........ 22\n')), [['Tomate', 25], ['Cebolla', 18], ['Papa', 22]]);
  assert.deepEqual(resumen(K.leerCsv('Tomate 25 pesos el kilo\nCebolla 18 pesos\n')), [['Tomate', 25, 'kg'], ['Cebolla', 18]]);
  assert.deepEqual(resumen(K.leerCsv('1. Tomate - 25\n2. Cebolla - 18\n3. Papa - 22\n')), [['Tomate', 25], ['Cebolla', 18], ['Papa', 22]]);
});

test('texto suelto: el número al final solo es precio si casi todos los renglones son así', () => {
  assert.deepEqual(resumen(K.leerCsv('Tomate 25\nCebolla 18\nAguacate 65\nCoca Cola 600 ml 18\n')), [['Tomate', 25], ['Cebolla', 18], ['Aguacate', 65], ['Coca Cola 600 ml', 18]]);
  assert.deepEqual(resumen(K.leerCsv('Tomate 25 kg\nCebolla 18 kg\nPapa 22 kg\n')), [['Tomate', 25, 'kg'], ['Cebolla', 18, 'kg'], ['Papa', 22, 'kg']]);
  // sin precios, los números del nombre se quedan en el nombre
  assert.deepEqual(resumen(K.leerCsv('Leche 1 litro\nAceite 900 ml\nTomate\n')), [['Leche 1 litro'], ['Aceite 900 ml'], ['Tomate']]);
});

test('texto suelto: secciones con «:» o en mayúsculas, notas y totales se saltan', () => {
  const l = K.leerCsv('Bebidas:\nAgua de horchata - 20\nRefresco - 18\nPlatillos:\nTacos al pastor - 15 c/u\nQuesadilla - 25\n');
  assert.deepEqual(l.filas.map((f) => [f.nombre, f.precio, f.unidad, f.categoria]), [
    ['Agua de horchata', 20, undefined, 'bebida'],
    ['Refresco', 18, undefined, 'bebida'],
    ['Tacos al pastor', 15, 'pieza', 'preparado'],
    ['Quesadilla', 25, undefined, 'preparado'],
  ]);
  const n = K.leerCsv('Tomate 25\nCebolla 18\n\nNotas: precios sujetos a cambio\nHuevo 50\n');
  assert.deepEqual(resumen(n), [['Tomate', 25], ['Cebolla', 18], ['Huevo', 50]]);
  assert.equal(n.ignoradas, 1);
});

test('texto suelto con comas: los miles y las comas del nombre no parten el renglón mal', () => {
  assert.deepEqual(resumen(K.leerCsv('Carne $1,250\nPollo $95\nQueso $180\n')), [['Carne', 1250], ['Pollo', 95], ['Queso', 180]]);
  assert.deepEqual(resumen(K.leerCsv('"Aceite, 1 litro",45\n"Sal, fina",12\n')), [['Aceite, 1 litro', 45], ['Sal, fina', 12]]);
  assert.deepEqual(resumen(K.leerCsv('Aceite, 1 litro - 45\nSal, fina - 12\nAzúcar, 1 kg - 30\n')), [['Aceite, 1 litro', 45], ['Sal, fina', 12], ['Azúcar, 1 kg', 30]]);
});

test('una sola columna de nombres, con o sin su título', () => {
  assert.deepEqual(resumen(K.leerCsv('Tomate\nCebolla\nAguacate\n')), [['Tomate'], ['Cebolla'], ['Aguacate']]);
  assert.deepEqual(resumen(K.leerCsv('Producto\nTomate\nCebolla\nAguacate\n')), [['Tomate'], ['Cebolla'], ['Aguacate']]);
});

/* ───────── unidades y precios con unidad ───────── */

test('«1 kg» y «1 litro» son «kg» y «litro»; el precio puede traer la unidad pegada', () => {
  assert.equal(K.leerUnidad('1 kg'), 'kg');
  assert.equal(K.leerUnidad('1 litro'), 'litro');
  assert.equal(K.leerUnidad('Bulto de 25 kg'), 'bulto de 25 kg');
  const l = K.leerCsv('Producto,Precio\nTomate,28/kg\nHuevo,3 c/u\nLeche,27 por litro\n');
  assert.deepEqual(l.filas.map((f) => [f.nombre, f.precio, f.unidad]), [['Tomate', 28, 'kg'], ['Huevo', 3, 'pieza'], ['Leche', 27, 'litro']]);
  assert.equal(K.pareceUnidad('por kilo'), true);
  assert.equal(K.pareceUnidad('Tomate'), false);
});

/* ───────── lo que la persona corrige manda ───────── */

test('si adivina mal, la persona elige la columna y se vuelve a leer', () => {
  const texto = 'Tomate,10,25\nCebolla,5,18\nAguacate,3,65\n';
  const sola = K.leerCsv(texto);
  assert.deepEqual(sola.filas.map((f) => f.precio), [10, 5, 3]);
  assert.deepEqual(sola.columnasDelArchivo.map((c) => c.indice), [0, 1, 2]);
  const corregida = K.leerCsv(texto, { columnas: { precio: 2, hay: 1 } });
  assert.deepEqual(corregida.filas.map((f) => [f.precio, f.disponible]), [[25, true], [18, true], [65, true]]);
  assert.equal(corregida.columnas.precio, 2);
  // elegir «ninguna» quita la columna; una columna no puede ser dos cosas a la vez
  assert.equal(K.leerCsv(texto, { columnas: { precio: -1 } }).filas[0].precio, undefined);
  const cambiada = K.leerCsv(texto, { columnas: { unidad: 1 } });
  assert.equal(cambiada.columnas.unidad, 1);
  assert.equal(cambiada.columnas.precio, -1);
  // sin la columna de nombres no hay lista: esa corrección no se acepta y se puede seguir corrigiendo
  const sinNombre = K.leerCsv(texto, { columnas: { precio: 0 } });
  assert.equal(sinNombre.error, undefined);
  assert.equal(sinNombre.columnas.nombre, 0);
  assert.equal(sinNombre.filas[0].nombre, 'Tomate');
  assert.equal(K.leerCsv(texto, { columnas: { nombre: -1 } }).columnas.nombre, 0);
});

test('cuenta cómo la leyó, con ejemplos de lo que adivinó', () => {
  const l = K.leerCsv('Tomate,10,25\nCebolla,5,18\nAguacate,3,65\n');
  const frases = K.comoSeLeyo(l);
  assert.match(frases[0], /^Nombres: Columna A, que adiviné \(trae Tomate, Cebolla, Aguacate…\)\.$/);
  assert.match(frases[1], /^Precios: Columna B, que adiviné \(trae 10, 5, 3…\)\.$/);
  const con = K.comoSeLeyo(K.leerCsv('Producto,Precio\nTomate,25\n'));
  assert.deepEqual(con, ['Nombres: «Producto».', 'Precios: «Precio».']);
  assert.match(K.comoSeLeyo(K.leerCsv('Tomate $25 kg\nCebolla $18 kg\n'))[0], /Cada renglón es un producto/);
  assert.match(K.comoSeLeyo(K.leerCsv('Producto,Precio\nNombre,Precio\nTomate,25\nTotal,25\n')).join(' '), /Salté 2 filas/);
  assert.match(K.comoSeLeyo(K.leerCsv('Verduras:\nTomate - 25\n')).join(' '), /Verduras/);
});

test('un archivo grande se corta en 1,500 y se sigue leyendo rápido', () => {
  const t0 = Date.now();
  const a = K.leerCsv('nombre,precio\n' + Array.from({ length: 1700 }, (_, i) => `Producto ${i},${i + 1}`).join('\n'));
  const b = K.leerCsv(Array.from({ length: 1700 }, (_, i) => `Producto ${i} $${i + 1} kg`).join('\n'));
  assert.equal(a.filas.length, 1500);
  assert.equal(a.cortado, true);
  assert.equal(b.filas.length, 1500);
  assert.equal(b.cortado, true);
  assert.ok(Date.now() - t0 < 3000);
});

/* ───────── libros con varias hojas ───────── */

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const fila = (n, celdas) => `<row r="${n}">${celdas.map(([c, v]) => (typeof v === 'number' ? `<c r="${c}${n}"><v>${v}</v></c>` : `<c r="${c}${n}" t="inlineStr"><is><t>${v}</t></is></c>`)).join('')}</row>`;
const hoja = (filas) => `${XML}<worksheet><sheetData>${filas.map((f, i) => fila(i + 1, f)).join('')}</sheetData></worksheet>`;
function libro(hojas) {
  const archivos = {
    'xl/workbook.xml': strToU8(
      `${XML}<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>` +
        hojas.map((h, i) => `<sheet name="${h.nombre}" sheetId="${i + 1}"${h.oculta ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('') +
        '</sheets></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(`${XML}<Relationships>${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="x" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`),
  };
  hojas.forEach((h, i) => (archivos[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(hoja(h.filas))));
  return zipSync(archivos);
}

test('un libro con una hoja por categoría: se leen todas y el nombre de la hoja es la categoría', () => {
  const bytes = libro([
    { nombre: 'Verduras', filas: [[['A', 'Producto'], ['B', 'Precio']], [['A', 'Tomate'], ['B', 25]], [['A', 'Cebolla'], ['B', 18]]] },
    { nombre: 'Frutas', filas: [[['A', 'Producto'], ['B', 'Precio']], [['A', 'Manzana'], ['B', 30]], [['A', 'Tomate'], ['B', 99]]] },
  ]);
  const r = L.archivoALista(bytes);
  assert.equal(r.ok, true);
  assert.deepEqual(r.hojas.map((h) => h.nombre), ['Verduras', 'Frutas']);
  assert.equal(r.texto, r.hojas[0].texto);
  const l = K.leerHojas(r.hojas);
  assert.deepEqual(l.filas.map((f) => [f.nombre, f.precio, f.categoria, f.hoja]), [
    ['Tomate', 25, 'verdura', 'Verduras'],
    ['Cebolla', 18, 'verdura', 'Verduras'],
    ['Manzana', 30, 'fruta', 'Frutas'],
  ]);
  assert.equal(l.repetidasEnArchivo, 1);
  assert.deepEqual(l.hojas, ['Verduras', 'Frutas']);
  assert.match(K.comoSeLeyo(l)[0], /Usé 2 hojas del libro: Verduras, Frutas/);
});

test('cada hoja puede traer sus columnas en otro orden; las hojas ocultas y las de notas se dejan fuera', () => {
  const bytes = libro([
    { nombre: 'Lista', filas: [[['A', 'Producto'], ['B', 'Precio']], [['A', 'Tomate'], ['B', 25]], [['A', 'Cebolla'], ['B', 18]]] },
    { nombre: 'Otra', filas: [[['A', 'Precio'], ['B', 'Descripción']], [['A', 30], ['B', 'Manzana']], [['A', 28], ['B', 'Pera']]] },
    { nombre: 'Interna', oculta: true, filas: [[['A', 'Secreto'], ['B', 1]]] },
    { nombre: 'Instrucciones', filas: [[['A', 'Llena la hoja con tus productos']], [['A', 'Un producto por fila']], [['A', 'Gracias por usar la plantilla']]] },
  ]);
  const r = L.archivoALista(bytes);
  assert.deepEqual(r.hojas.map((h) => h.nombre), ['Lista', 'Otra', 'Instrucciones']);
  const l = K.leerHojas(r.hojas);
  assert.deepEqual(l.filas.map((f) => [f.nombre, f.precio]), [['Tomate', 25], ['Cebolla', 18], ['Manzana', 30], ['Pera', 28]]);
  assert.deepEqual(l.hojasOmitidas, ['Instrucciones']);
});

test('una hoja vacía al principio no impide leer la siguiente; un libro de una hoja se lee igual que siempre', () => {
  const r = L.archivoALista(libro([{ nombre: 'Vacía', filas: [] }, { nombre: 'Datos', filas: [[['A', 'Tomate'], ['B', 25]], [['A', 'Cebolla'], ['B', 18]]] }]));
  assert.equal(r.ok, true);
  assert.deepEqual(r.hojas.map((h) => h.nombre), ['Datos']);
  assert.deepEqual(resumen(K.leerHojas(r.hojas)), [['Tomate', 25], ['Cebolla', 18]]);
  const texto = L.archivoALista(new TextEncoder().encode('Tomate $25 kg\nCebolla $18 kg\n'));
  assert.equal(texto.de, 'texto');
  assert.deepEqual(texto.hojas.map((h) => h.nombre), ['']);
  assert.deepEqual(resumen(K.leerHojas(texto.hojas)), [['Tomate', 25, 'kg'], ['Cebolla', 18, 'kg']]);
});

test('un libro de LibreOffice con varias hojas también se lee entero', () => {
  const tabla = (nombre, filas) =>
    `<table:table table:name="${nombre}">` +
    filas.map((f) => `<table:table-row>${f.map((v) => (typeof v === 'number' ? `<table:table-cell office:value-type="float" office:value="${v}"><text:p>${v}</text:p></table:table-cell>` : `<table:table-cell office:value-type="string"><text:p>${v}</text:p></table:table-cell>`)).join('')}</table:table-row>`).join('') +
    '</table:table>';
  const bytes = zipSync({
    mimetype: strToU8('application/vnd.oasis.opendocument.spreadsheet'),
    'content.xml': strToU8(`${XML}<office:document-content><office:body><office:spreadsheet>${tabla('Pan', [['Bolillo', 3], ['Concha', 12]])}${tabla('Bebidas', [['Agua', 15], ['Refresco', 18]])}</office:spreadsheet></office:body></office:document-content>`),
  });
  const r = L.archivoALista(bytes);
  assert.equal(r.de, 'ods');
  assert.deepEqual(r.hojas.map((h) => h.nombre), ['Pan', 'Bebidas']);
  const l = K.leerHojas(r.hojas);
  assert.deepEqual(l.filas.map((f) => [f.nombre, f.precio, f.categoria]), [['Bolillo', 3, 'pan'], ['Concha', 12, 'pan'], ['Agua', 15, 'bebida'], ['Refresco', 18, 'bebida']]);
});

/* ───────── la pantalla ───────── */

test('la pantalla usa el lector libre, explica cómo leyó y deja corregir las columnas', () => {
  const p = leer('src/app/importar-productos.tsx');
  assert.match(p, /leerHojas\(hojas\)/);
  assert.match(p, /comoSeLeyo\(lectura\)/);
  assert.match(p, /Así leí tu lista/);
  assert.match(p, /¿No quedó bien\? Elegir las columnas/);
  assert.match(p, /leerHojas\(fuente, \{ columnas: nuevas \}\)/);
  assert.match(p, /empezar\(d\.hojas, nombre\)/);
  assert.match(p, /No necesita un formato especial/);
  assert.match(p, /Tomate \$25 kg/);
  assert.ok(!/leerCsv/.test(p), 'la pantalla debe leer con leerHojas');
  // un libro con varias hojas no se puede corregir columna por columna
  assert.match(p, /fuente\.length === 1 && lectura\.hojas\.length === 0 && lectura\.modo !== 'lineas'/);
});
