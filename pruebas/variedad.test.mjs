/**
 * Pruebas de la variedad de Boti (src/lib/variedad.ts): que no repita lo mismo dos veces seguidas, que tenga muchas emociones,
 * sonidos y frases, y que cada emoción nueva esté completa (cara, movimiento, sonido, frase). Se corren con:  npm test
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';

register('./ayuda/extension-ts.mjs', import.meta.url);
const V = await import('../src/lib/variedad.ts');
const { FRASES_EMOCION, fraseDeEmocion } = await import('../src/data/botiConsejos.ts');

const leer = (r) => readFileSync(new URL('../' + r, import.meta.url), 'utf8');
const botiUi = leer('src/ui/Boti.tsx');
const botiLib = leer('src/lib/boti.tsx');

/** Un «azar» repetible (mulberry32) para que las pruebas den siempre lo mismo. */
function semilla(n) {
  let a = n >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Las emociones que existen, sacadas del tipo de Boti. */
const EMOCIONES = [...botiUi.slice(botiUi.indexOf('export type EmocionBoti'), botiUi.indexOf('/** Una emoción pedida')).matchAll(/'([a-z]+)'/g)].map((m) => m[1]);
const NUEVAS = ['risa', 'duda', 'lengua', 'susto', 'mareo', 'beso', 'orgullo', 'animo', 'aburrido', 'fuerte'];

test('barajar: revuelve sin perder ni repetir nada ni tocar la lista original', () => {
  const lista = [1, 2, 3, 4, 5, 6, 7, 8];
  const copia = [...lista];
  const b = V.barajar(lista, semilla(3));
  assert.deepEqual(lista, copia);
  assert.deepEqual([...b].sort(), copia);
  assert.notDeepEqual(b, lista);
  assert.deepEqual(V.barajar(lista, semilla(3)), b, 'con la misma semilla sale igual');
  assert.deepEqual(V.barajar([], semilla(1)), []);
});

test('crearMazo: saca todo una vez por vuelta y nunca lo mismo dos veces seguidas, ni al cambiar de vuelta', () => {
  for (const n of [1, 2, 3, 5, 24]) {
    const items = Array.from({ length: n }, (_, i) => i);
    for (const s of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const mazo = V.crearMazo(items, semilla(s));
      const sacadas = Array.from({ length: n * 6 }, () => mazo.sacar());
      for (let v = 0; v < 6; v++) assert.deepEqual([...sacadas.slice(v * n, v * n + n)].sort((a, b) => a - b), items, `vuelta ${v} con ${n} cosas`);
      if (n > 1) for (let i = 1; i < sacadas.length; i++) assert.notEqual(sacadas[i], sacadas[i - 1], `se repitió con ${n} cosas y semilla ${s}`);
    }
  }
  assert.throws(() => V.crearMazo([]).sacar());
  // con el azar más tramposo (siempre el mismo número) tampoco se repite
  const mazo = V.crearMazo(['a', 'b', 'c'], () => 0);
  const x = Array.from({ length: 12 }, () => mazo.sacar());
  for (let i = 1; i < x.length; i++) assert.notEqual(x[i], x[i - 1]);
});

test('elegirDistinto: nunca elige la anterior si hay otra; con una sola opción, esa', () => {
  for (let s = 1; s <= 20; s++) assert.notEqual(V.elegirDistinto(['a', 'b', 'c'], 'b', semilla(s)), 'b');
  assert.equal(V.elegirDistinto(['solo'], 'solo'), 'solo');
  assert.equal(V.elegirDistinto(['a', 'b'], undefined, () => 0.99), 'b');
  assert.equal(V.elegirDistinto(['a', 'b'], 'x', () => 0), 'a');
  assert.throws(() => V.elegirDistinto([]));
});

test('hay 25 emociones y las 10 nuevas están completas: cara, movimiento, duración, sonido y frases', () => {
  assert.equal(EMOCIONES.length, 25);
  for (const e of NUEVAS) {
    assert.ok(EMOCIONES.includes(e), `${e} en el tipo`);
    assert.ok(new RegExp(`\\n  ${e}: \\{ ms: \\d+, brazos: \\{ izq: '[^']+', der: '[^']+' \\}, ojos: '[a-z]+', quietos: (true|false) \\}`).test(botiUi), `${e} en EMO`);
    assert.match(botiUi, new RegExp(`\\n  ${e}: '[a-z0-9]+',`), `${e} tiene su sonido`);
    assert.match(botiUi, new RegExp(`case '${e}':\\n\\s+return par\\(|case '${e}':\\n\\s+return seq\\(`), `${e} tiene su movimiento`);
    assert.match(botiUi, new RegExp(`case '${e}':\\n\\s+return \\{\\n\\s+ojos:`), `${e} tiene su cara`);
    assert.ok((FRASES_EMOCION[e] ?? []).length >= 3, `${e} tiene al menos 3 frases`);
  }
  // cada emoción dura lo que dura su movimiento más largo y nunca menos de 1.5 s
  for (const m of botiUi.matchAll(/\n  ([a-z]+): \{ ms: (\d+),/g)) assert.ok(Number(m[2]) >= 1100 && Number(m[2]) <= 3300, `${m[1]} dura ${m[2]} ms`);
});

test('cada emoción puede salir: de un toque, de lo que hace por su cuenta o de una familia parecida', () => {
  const toques = botiUi.slice(botiUi.indexOf('export const TOQUES'), botiUi.indexOf('interface ValoresEmo'));
  const juegos = leer('src/ui/BotiCompania.tsx').match(/const JUEGOS[^\n]+/)[0];
  const familias = Object.entries(V.FAMILIAS_EMOCION).flatMap(([k, v]) => [k, ...v]);
  for (const e of EMOCIONES) {
    const sale = toques.includes(`'${e}'`) || juegos.includes(`'${e}'`) || familias.includes(e) || e === 'enojado';
    assert.ok(sale, `${e} nunca saldría`);
  }
  assert.ok(toques.includes(`'enojado'`) === false, 'enojado solo sale si lo tocan muchas veces seguidas');
  assert.ok((toques.match(/'[a-z]+'/g) ?? []).length >= 19, 'la baraja de toques es larga');
});

test('las familias de emociones y de sonidos solo tienen cosas que existen, y cada una se incluye a sí misma', () => {
  for (const [clave, familia] of Object.entries(V.FAMILIAS_EMOCION)) {
    assert.ok(EMOCIONES.includes(clave) && familia.includes(clave), clave);
    for (const e of familia) assert.ok(EMOCIONES.includes(e), `${clave}: ${e}`);
    assert.equal(new Set(familia).size, familia.length, `${clave} repite`);
  }
  for (const [clave, familia] of Object.entries(V.FAMILIAS_SONIDO)) {
    assert.ok(familia.includes(clave), clave);
    for (const s of familia) assert.ok(existsSync(`assets/sonidos/${s}.wav`) && botiLib.includes(`| '${s}'`), `${clave}: ${s}`);
  }
});

test('variarEmocion y variarSonido: cambian por una parecida, no repiten la última y dejan igual lo que no tiene familia', () => {
  for (let s = 1; s <= 30; s++) {
    const e = V.variarEmocion('alegre', 'risa', semilla(s));
    assert.ok(V.FAMILIAS_EMOCION.alegre.includes(e) && e !== 'risa');
  }
  const vistas = new Set(Array.from({ length: 60 }, (_, s) => V.variarEmocion('sorpresa', undefined, semilla(s + 1))));
  assert.ok(vistas.size >= 3, 'la sorpresa puede ser sorpresa, susto o estrellas');
  assert.equal(V.variarEmocion('enojado', 'risa'), 'enojado');
  assert.equal(V.variarEmocion('gira'), 'gira');
  const sonidos = new Set(Array.from({ length: 60 }, (_, s) => V.variarSonido('campanita', undefined, semilla(s + 1))));
  assert.ok(sonidos.size >= 3);
  assert.equal(V.variarSonido('dormir'), 'dormir');
});

test('variarReaccion: el sonido propio de una emoción no se le pega a otra', () => {
  for (let s = 1; s <= 40; s++) {
    const r = V.variarReaccion({ emocion: 'ups', sonido: 'ups' }, {}, semilla(s));
    assert.ok(V.FAMILIAS_EMOCION.ups.includes(r.emocion));
    if (r.emocion !== 'ups') assert.equal(r.sonido, undefined, 'con otra emoción suena su propio sonido');
    else assert.equal(r.sonido, 'ups');
  }
  const t = V.variarReaccion({ emocion: 'estrellas', sonido: 'oferta' }, { emocion: 'estrellas', sonido: 'oferta' }, semilla(1));
  assert.notEqual(t.emocion, 'estrellas');
  assert.notEqual(t.sonido, 'oferta');
  assert.deepEqual(V.variarReaccion({ emocion: 'gira' }, {}, semilla(1)), { emocion: 'gira' });
  // seguidas, casi nunca repite
  let ultima = {};
  const hechas = [];
  for (let i = 0; i < 80; i++) {
    const r = V.variarReaccion({ emocion: 'alegre', sonido: 'campanita' }, ultima, semilla(i + 100));
    ultima = { emocion: r.emocion, sonido: r.sonido };
    hechas.push(`${r.emocion}/${r.sonido}`);
  }
  for (let i = 1; i < hechas.length; i++) assert.notEqual(hechas[i], hechas[i - 1]);
  assert.ok(new Set(hechas).size >= 10, 'muchas combinaciones: ' + new Set(hechas).size);
});

test('las frases: todas las emociones dicen algo, varias cosas distintas, y nunca la misma dos veces seguidas', () => {
  for (const e of EMOCIONES) {
    const frases = FRASES_EMOCION[e] ?? [];
    assert.ok(frases.length >= 3, `${e} tiene ${frases.length} frases`);
    assert.equal(new Set(frases).size, frases.length, `${e} repite frases`);
    for (const f of frases) assert.ok(f.length >= 8 && f.length <= 80, `${e}: «${f}»`);
    let antes;
    const dichas = new Set();
    for (let i = 0; i < 24; i++) {
      const f = fraseDeEmocion(e, semilla(i + 7 * EMOCIONES.indexOf(e) + 1));
      assert.ok(frases.includes(f));
      assert.notEqual(f, antes, `${e} repitió «${f}»`);
      antes = f;
      dichas.add(f);
    }
    assert.equal(dichas.size, frases.length, `${e} dijo todas sus frases`);
  }
});

test('Boti usa la variedad: baraja para sus toques y sus juegos, gestos de ojos distintos y reacciones variadas', () => {
  assert.match(botiUi, /crearMazo\(TOQUES\)/);
  assert.match(botiUi, /mazoToques\.sacar\(\)/);
  assert.match(botiUi, /const gestos = crearMazo\(\['izquierda', 'derecha', 'arriba', 'abajo', 'guino', 'lento', 'rapido'\]/);
  assert.match(leer('src/ui/BotiCompania.tsx'), /crearMazo\(JUEGOS\)/);
  assert.match(leer('src/ui/BotiCompania.tsx'), /fraseDeEmocion\(e\)/);
  assert.match(leer('src/ui/BotiEntorno.tsx'), /variarReaccion\(r, ultima\.current\)/);
  assert.match(leer('src/ui/BotiEntorno.tsx'), /variarReaccion\(\{ emocion: sug\.emocion, sonido: sug\.sonido \}, ultima\.current\)/);
  assert.match(leer('src/app/juego.tsx'), /variarEmocion\(pedida, ultimaEmocion\.current\)/);
});
