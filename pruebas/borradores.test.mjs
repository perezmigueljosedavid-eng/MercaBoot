/**
 * Pruebas de los productos en borrador: el comerciante guarda un producto que todavía no está listo y sus clientes no lo ven
 * hasta que lo publica. Se revisa lo que se puede probar sin la base de datos real (las ayudas, cómo se lee un producto, que
 * la actualización SQL solo agregue y cierre las puertas que tiene que cerrar, y que las pantallas pregunten antes de publicar).
 * Los escenarios contra la base de datos de verdad se corrieron aparte, con marcha atrás. Se corren con:  npm test.
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';

register('./ayuda/extension-ts.mjs', import.meta.url);
const B = await import('../src/lib/borradores.ts');
const N = await import('../src/lib/nube.ts');

const leer = (ruta) => readFileSync(new URL('../' + ruta, import.meta.url), 'utf8');
const sinComentariosSql = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');

const prod = (id, extra = {}) => ({ id, negocioId: 'n1', nombre: id, unidad: 'pieza', disponible: true, categoria: 'otro', apartado: 0, actualizado: 0, ...extra });

/* ───────── las ayudas ───────── */

test('un producto sin el dato «borrador» está publicado', () => {
  assert.equal(B.esBorrador(prod('a')), false);
  assert.equal(B.esBorrador(prod('b', { borrador: false })), false);
  assert.equal(B.esBorrador(prod('c', { borrador: true })), true);
});

test('los clientes solo reciben lo publicado y el dueño tiene sus borradores aparte', () => {
  const todos = [prod('a'), prod('b', { borrador: true }), prod('c', { borrador: false }), prod('d', { borrador: true })];
  assert.deepEqual(B.soloPublicados(todos).map((p) => p.id), ['a', 'c']);
  assert.deepEqual(B.soloBorradores(todos).map((p) => p.id), ['b', 'd']);
  assert.equal(B.soloPublicados(todos).length + B.soloBorradores(todos).length, todos.length);
});

test('los textos de borradores usan singular y plural', () => {
  assert.equal(B.textoBorradores(1), '1 borrador');
  assert.equal(B.textoBorradores(3), '3 borradores');
});

test('antes de publicar se le dice al comerciante que los clientes lo ven al momento y que no hay vuelta atrás', () => {
  const uno = B.textoPublicar(['Quesillo']);
  assert.match(uno.titulo, /¿Publicar «Quesillo»\?/);
  assert.match(uno.texto, /clientes/);
  assert.match(uno.texto, /Agotado/);
  const varios = B.textoPublicar(['A', 'B', 'C']);
  assert.match(varios.titulo, /3 productos/);
});

test('el aviso de «sin publicados» solo sale cuando hay borradores y nada publicado', () => {
  assert.equal(B.avisoSinPublicados(5, 2), null);
  assert.equal(B.avisoSinPublicados(0, 0), null);
  assert.match(B.avisoSinPublicados(0, 2), /sin productos.*2 borradores/);
  assert.match(B.avisoSinPublicados(0, 1), /1 borrador\b/);
});

/* ───────── cómo se lee un producto de la base de datos ───────── */

const fila = (extra = {}) => ({
  id: 'p1', negocio_id: 'n1', nombre: 'Tamal', precio: 20, unidad: 'pieza', disponible: true, categoria: 'otro',
  por_encargo: false, cantidad: null, apartado: 0, actualizado: '2026-12-13T10:00:00Z', ...extra,
});

test('al leer un producto, «borrador» solo vale si la base de datos lo dice (y las bases sin la columna siguen funcionando)', () => {
  assert.equal(N.productoDeFila(fila({ borrador: true })).borrador, true);
  assert.equal(N.productoDeFila(fila({ borrador: false })).borrador, undefined);
  assert.equal(N.productoDeFila(fila()).borrador, undefined);
  assert.equal(N.productoDeFila(fila({ borrador: null })).borrador, undefined);
});

test('la lista de columnas que se pide incluye «borrador»', () => {
  assert.match(N.COLUMNAS_PRODUCTO, /,borrador$/);
});

/* ───────── la actualización de la base de datos ───────── */

test('la actualización SQL solo agrega y cierra las puertas necesarias', () => {
  const sql = leer('supabase/actualizacion-v2-borradores.sql');
  const limpio = sinComentariosSql(sql);
  assert.ok(!/\bdrop\b|\btruncate\b/i.test(limpio), 'no borra nada');
  // columna: los productos que ya existen quedan publicados
  assert.match(limpio, /add column if not exists borrador boolean not null default false/);
  // lectura: un borrador solo lo ve su dueño (regla que se suma a la anterior)
  assert.match(limpio, /as restrictive for select to authenticated/);
  assert.match(limpio, /not borrador\s+or exists \(select 1 from public\.negocios n where n\.id = negocio_id and n\.dueno_id = \(select auth\.uid\(\)\)\)/);
  // pedidos: un borrador no entra a un pedido ni como producto ni como «cámbialo por»
  assert.match(limpio, /before insert or update of producto_id, propuesta_producto_id on public\.detalle_pedido/);
  assert.match(limpio, /p\.borrador and p\.id in \(new\.producto_id, new\.propuesta_producto_id\)/);
  // publicar es de una sola vía
  assert.match(limpio, /old\.borrador = false and new\.borrador = true/);
  // se puede correr varias veces
  assert.ok(!/create policy productos_sin_borradores[\s\S]*?\n\s*create policy/.test(limpio));
  assert.match(limpio, /if not exists \([\s\S]*?policyname = 'productos_sin_borradores'/);
});

test('el archivo grande de la base de datos incluye la parte de borradores y está al día', () => {
  const todo = leer('supabase/actualizacion-v2-todo.sql');
  assert.match(todo, /productos_sin_borradores/);
  assert.match(todo, /Productos en borrador/);
  // el armador revisa que esté al día y que sea solo aditivo
  const salida = execFileSync('node', ['scripts/armar-sql-v2.cjs', '--revisar'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
  assert.match(salida, /al día/);
});

/* ───────── la app ───────── */

test('el store separa lo publicado de los borradores y no avisa «ya hay» de un borrador', () => {
  const t = leer('src/store.tsx');
  assert.match(t, /soloPublicados\(base\.productos\)/);
  assert.match(t, /soloBorradores\(base\.productos\)/);
  assert.match(t, /productos: publicados,\s*borradores,/);
  // solo se manda «borrador» si es borrador (una base sin la actualización sigue guardando productos publicados)
  assert.match(t, /\.\.\.\(d\.borrador \? \{ borrador: true \} : \{\}\)/);
  // publicar es de una vía: solo se manda false, y solo si de verdad era borrador
  assert.match(t, /d\.borrador === false && prod\.borrador/);
  // «avísame cuando haya»: no por un borrador; sí al publicarlo
  assert.match(t, /if \(fila\.disponible && !fila\.borrador\) avisarDeProductos/);
  assert.match(t, /!nueva\.borrador && nueva\.disponible && \(!prod\.disponible \|\| prod\.borrador\)/);
  assert.match(t, /const publicarProductos = useCallback/);
  assert.match(t, /update\(\{ borrador: false \}\)\.in\('id', tanda\)/);
});

test('el formulario deja elegir entre publicar y dejar en borrador, y pregunta antes de publicar un borrador', () => {
  const t = leer('src/app/producto-form.tsx');
  assert.match(t, /Publicarlo ya/);
  assert.match(t, /Dejarlo en borrador/);
  assert.match(t, /\[\.\.\.s\.productos, \.\.\.s\.borradores\]\.find/);
  // un producto ya publicado no tiene la opción de volver a borrador
  assert.match(t, /const eligeEstado = !previo \|\| !!previo\.borrador;/);
  assert.match(t, /\.\.\.\(eligeEstado \? \{ borrador: comoBorrador \} : \{\}\)/);
  // publicar un borrador pasa primero por la ventana de confirmación
  assert.match(t, /publicaAhora \? \(\) => setConfirmarPublicar\(true\)/);
  assert.match(t, /titulo=\{`¿Publicar «\$\{previo\?\.nombre \?\? ''\}»\?`\}/);
});

test('«Mis productos» tiene la pestaña de borradores y publica solo después de confirmar', () => {
  const t = leer('src/app/comerciante/productos.tsx');
  assert.match(t, /Borradores \(\$\{borradores\.length\}\)/);
  assert.match(t, /Solo tú ves tus borradores/);
  assert.match(t, /onPress=\{\(\) => setPorPublicar\(/);
  // publicarProductos solo se llama desde la confirmación
  const llamadas = [...t.matchAll(/publicarProductos\(/g)];
  assert.equal(llamadas.length, 1);
  assert.match(t.slice(Math.max(0, llamadas[0].index - 400), llamadas[0].index), /async function confirmarPublicar/);
  assert.match(t, /onConfirmar=\{\(\) => void confirmarPublicar\(\)\}/);
});

test('catálogo, importar y escanear cuentan los borradores (la base de datos no deja repetir nombres)', () => {
  for (const f of ['catalogo', 'importar-productos', 'escanear']) {
    assert.match(leer(`src/app/${f}.tsx`), /\[\.\.\.s\.productos, \.\.\.s\.borradores\]/, f);
  }
});

test('las pantallas de los clientes siguen leyendo solo lo publicado', () => {
  for (const f of ['src/app/cliente/buscar.tsx', 'src/app/negocio/[id].tsx', 'src/lib/usarDatos.ts']) {
    const t = leer(f);
    assert.ok(!/s\.borradores/.test(t), `${f} no mezcla borradores`);
    assert.match(t, /s\.productos/);
  }
});
