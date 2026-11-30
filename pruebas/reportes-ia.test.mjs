/**
 * Pruebas automáticas de «Reportar esta receta» (las recetas que escribe la IA).
 * Se corren con:  npm test   (necesita Node 22.18 o más nuevo; GitHub las corre solo en cada subida).
 *
 * Cubren: que los motivos que ofrece la app sean EXACTAMENTE los que acepta la base de datos, que la app llame a la función con los
 * nombres de parámetros correctos, que la función quede cerrada para quien no tiene sesión, y el texto que se guarda con el reporte.
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MAX_CONTENIDO_REPORTE, MOTIVOS_RECETA_IA, textoDeReceta } from '../src/ia/reporteIA.ts';

const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8');
const SQL = leer('../supabase/actualizacion-v2-reportes-ia.sql');
const SQL_TODO = leer('../supabase/actualizacion-v2-todo.sql');
const SEGURIDAD = leer('../src/lib/seguridad.ts');

/** «'a', 'b', 'c'» → ['a', 'b', 'c'] */
const lista = (texto) => [...texto.matchAll(/'([^']+)'/g)].map((m) => m[1]);

test('los motivos de la app son los mismos que acepta la tabla reportes_ia', () => {
  const enTabla = lista(SQL.match(/motivo\s+text not null check \(motivo in \(([^)]*)\)\)/)?.[1] ?? '');
  assert.ok(enTabla.length >= 4, 'no se encontró la lista de motivos de la tabla');
  assert.deepEqual([...MOTIVOS_RECETA_IA.map((m) => m.clave)].sort(), [...enTabla].sort());
});

test('los motivos de la app son los mismos que acepta la función reportar_receta_ia', () => {
  const enFuncion = lista(SQL.match(/p_motivo not in \(([^)]*)\)/)?.[1] ?? '');
  assert.deepEqual([...MOTIVOS_RECETA_IA.map((m) => m.clave)].sort(), [...enFuncion].sort());
});

test('cada motivo se explica con palabras sencillas', () => {
  for (const m of MOTIVOS_RECETA_IA) {
    assert.ok(m.etiqueta.length >= 5 && m.etiqueta.length <= 40, `etiqueta de ${m.clave}`);
    assert.ok(m.ayuda.length >= 8 && m.ayuda.length <= 100, `ayuda de ${m.clave}`);
  }
  assert.equal(new Set(MOTIVOS_RECETA_IA.map((m) => m.clave)).size, MOTIVOS_RECETA_IA.length, 'sin motivos repetidos');
});

test('la app llama a la función con los mismos parámetros que tiene en la base de datos', () => {
  const firma = SQL.match(/function public\.reportar_receta_ia\(([^)]*)\)/)?.[1] ?? '';
  const parametros = [...firma.matchAll(/\b(p_[a-z]+)\s+text/g)].map((m) => m[1]);
  assert.deepEqual(parametros, ['p_clave', 'p_titulo', 'p_contenido', 'p_motivo', 'p_detalle']);
  const llamada = SEGURIDAD.match(/rpc\('reportar_receta_ia', \{([^}]*)\}/)?.[1] ?? '';
  assert.ok(llamada, 'seguridad.ts no llama a reportar_receta_ia');
  for (const p of parametros) assert.ok(llamada.includes(`${p}:`), `la app no manda ${p}`);
});

test('la función queda cerrada para todos y abierta solo a quien tiene sesión; la tabla no se lee desde la app', () => {
  assert.match(SQL, /revoke all on function public\.reportar_receta_ia\(text, text, text, text, text\) from public, anon, authenticated;/);
  assert.match(SQL, /grant execute on function public\.reportar_receta_ia\(text, text, text, text, text\) to authenticated;/);
  assert.doesNotMatch(SQL, /grant execute[^;]*\banon\b/i);
  assert.match(SQL, /alter table public\.reportes_ia enable row level security;/);
  assert.match(SQL, /revoke all on public\.reportes_ia from public, anon, authenticated;/);
  assert.match(SQL, /security definer set search_path = public/);
  assert.match(SQL, /if v_uid is null then return 'Inicia sesión para continuar\.'/);
  assert.match(SQL, /perform public\._limite\('reportes_ia', 20, 3600\)/, 'debe tener tope por hora');
});

test('la actualización solo agrega (sin DROP ni TRUNCATE) y va dentro del archivo único', () => {
  const sinComentarios = SQL.replace(/--[^\n]*/g, ' ');
  assert.doesNotMatch(sinComentarios, /\b(drop|truncate)\b/i);
  assert.doesNotMatch(sinComentarios, /\balter\s+table\b[^;]*\b(drop|rename)\b/i);
  assert.ok(SQL_TODO.includes('create table if not exists public.reportes_ia'), 'falta en actualizacion-v2-todo.sql: corre node scripts/armar-sql-v2.cjs');
  assert.ok(SQL_TODO.includes('create or replace function public.reportar_receta_ia'), 'falta en actualizacion-v2-todo.sql');
});

const RECETA = {
  nombre: 'Galletas de naranja',
  ing: [{ txt: '2 tazas de harina' }, { txt: '1 naranja' }, { txt: 'mantequilla' }],
  pasos: ['Mezcla la harina con la mantequilla.', 'Agrega la ralladura.\nHornea 12 minutos.'],
  tip: 'Déjalas enfriar.',
  aviso: undefined,
};

test('textoDeReceta: la receta en una sola línea, con nombre, ingredientes y pasos numerados', () => {
  const t = textoDeReceta(RECETA);
  assert.ok(!/[\r\n]/.test(t), 'una sola línea');
  assert.ok(t.startsWith('Galletas de naranja. Ingredientes: 2 tazas de harina; 1 naranja; mantequilla.'));
  assert.ok(t.includes('Pasos: 1) Mezcla la harina con la mantequilla. 2) Agrega la ralladura. Hornea 12 minutos.'));
  assert.ok(t.endsWith('Consejo: Déjalas enfriar.'));
  assert.ok(!t.includes('Aviso:'), 'sin aviso no se agrega');
});

test('textoDeReceta: incluye el aviso de seguridad y nunca pasa del máximo que acepta la base de datos', () => {
  assert.ok(textoDeReceta({ ...RECETA, aviso: 'Cuece bien el huevo.' }).includes('Aviso: Cuece bien el huevo.'));
  const enorme = textoDeReceta({ ...RECETA, pasos: Array.from({ length: 200 }, (_, i) => `Paso largo número ${i} con muchas palabras para llenar el espacio`) });
  assert.equal(enorme.length, MAX_CONTENIDO_REPORTE);
  assert.equal(MAX_CONTENIDO_REPORTE, 2000, 'la tabla acepta hasta 2000');
  assert.match(SQL, /char_length\(contenido\) <= 2000/);
});
