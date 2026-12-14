/**
 * Pruebas de «Regalitos de Boti» (src/lib/regalitos.ts y los sonidos nuevos): qué abre cada rango, que lo que está puesto
 * nunca sea algo sin abrir, y que cada regalo tenga todo lo que necesita (colores, sonidos, dibujo).
 * Se corren con:  npm test   (Node 22.18 o más nuevo).
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';

register('./ayuda/extension-ts.mjs', import.meta.url);
const R = await import('../src/lib/regalitos.ts');
const S = await import('../src/lib/sonidosBoti.ts');
const J = await import('../src/lib/juegoBoti.ts');

const leer = (r) => readFileSync(new URL('../' + r, import.meta.url), 'utf8');
const ids = (lista) => lista.map((r) => r.id);

test('hay 15 regalos: 5 de cada clase, sin repetir', () => {
  assert.equal(R.REGALOS.length, 15);
  for (const tipo of ['sombrero', 'cielo', 'sonido']) {
    const de = R.regalosDe(tipo);
    assert.equal(de.length, 5, tipo);
    assert.equal(new Set(ids(de)).size, 5, `ids repetidos en ${tipo}`);
  }
  assert.deepEqual(
    R.TIPOS.map((t) => t.tipo),
    ['sombrero', 'cielo', 'sonido'],
  );
});

test('cada rango abre uno de cada clase, y el de inicio viene abierto', () => {
  for (let rango = 0; rango < J.RANGOS.length; rango++) {
    const de = R.REGALOS.filter((r) => r.rango === rango);
    assert.deepEqual(de.map((r) => r.tipo).sort(), ['cielo', 'sombrero', 'sonido'], `rango ${rango}`);
  }
  assert.equal(R.abiertosCon(0).length, 3);
  assert.deepEqual(ids(R.abiertosCon(0)).sort(), ['boti', 'dia', 'ninguno']);
  assert.equal(R.abiertosCon(3000).length, 15);
});

test('el récord abre justo con los puntos de cada rango', () => {
  const limites = [
    [0, 0],
    [299, 0],
    [300, 1],
    [799, 1],
    [800, 2],
    [1599, 2],
    [1600, 3],
    [2999, 3],
    [3000, 4],
    [99999, 4],
  ];
  for (const [record, pos] of limites) assert.equal(R.posicionDeRango(record), pos, `récord ${record}`);
  assert.equal(R.resumenDeRegalos(800).abiertos, 9);
  assert.equal(R.resumenDeRegalos(800).total, 15);
  const lentes = R.regaloPorId('sombrero', 'lentes');
  assert.equal(R.estaAbierto(lentes, 799), false);
  assert.equal(R.estaAbierto(lentes, 800), true);
});

test('regalosNuevos: lo que se abre al subir de rango', () => {
  assert.deepEqual(ids(R.regalosNuevos(0, 300)).sort(), ['cajita', 'menta', 'monio']);
  assert.deepEqual(R.regalosNuevos(300, 700), []);
  assert.deepEqual(R.regalosNuevos(3000, 0), []);
  // saltando varios rangos de golpe se abren todos los de en medio
  assert.equal(R.regalosNuevos(0, 3000).length, 12);
  assert.equal(R.regalosNuevos(299, 800).length, 6);
});

test('faltanPuntos cuenta lo que falta para abrir', () => {
  const corona = R.regaloPorId('sombrero', 'corona');
  assert.equal(R.faltanPuntos(corona, 0), 3000);
  assert.equal(R.faltanPuntos(corona, 2950), 50);
  assert.equal(R.faltanPuntos(corona, 3000), 0);
  assert.equal(R.faltanPuntos(R.regaloPorId('sombrero', 'ninguno'), 0), 0);
  assert.equal(R.faltanPuntos(corona, Number.NaN), 3000);
  assert.equal(R.faltanPuntos(corona, -50), 3000);
});

test('lo que está puesto nunca es algo sin abrir ni algo inventado', () => {
  assert.deepEqual(R.leerPuesto(null, 0), R.PUESTO_INICIAL);
  assert.deepEqual(R.leerPuesto('', 5000), R.PUESTO_INICIAL);
  assert.deepEqual(R.leerPuesto('esto no es json', 5000), R.PUESTO_INICIAL);
  assert.deepEqual(R.leerPuesto('null', 5000), R.PUESTO_INICIAL);
  assert.deepEqual(R.leerPuesto('[1,2]', 5000), R.PUESTO_INICIAL);
  assert.deepEqual(R.leerPuesto('"corona"', 5000), R.PUESTO_INICIAL);
  // sin abrir: vuelve a lo de inicio, aunque alguien edite lo guardado
  assert.deepEqual(R.leerPuesto(JSON.stringify({ sombrero: 'corona', cielo: 'aurora', sonido: 'burbujas' }), 100), R.PUESTO_INICIAL);
  // abierto: se respeta; cada clase se revisa por separado
  assert.deepEqual(R.leerPuesto(JSON.stringify({ sombrero: 'lentes', cielo: 'aurora', sonido: 'campanas' }), 800), { sombrero: 'lentes', cielo: 'dia', sonido: 'campanas' });
  // ids que no existen, de otro tipo o con trampa
  for (const raro of ['__proto__', 'constructor', 'toString', 'lentes ', 'LENTES', 7, null, {}, ['lentes']]) {
    assert.equal(R.leerPuesto(JSON.stringify({ sombrero: raro }), 5000).sombrero, 'ninguno', String(raro));
  }
  // un regalo de otra clase no sirve (un cielo no se pone de sombrero)
  assert.equal(R.leerPuesto(JSON.stringify({ sombrero: 'aurora' }), 5000).sombrero, 'ninguno');
});

test('ponerRegalo y puestoValido', () => {
  const lentes = R.regaloPorId('sombrero', 'lentes');
  const corona = R.regaloPorId('sombrero', 'corona');
  assert.deepEqual(R.ponerRegalo(R.PUESTO_INICIAL, lentes, 800), { sombrero: 'lentes', cielo: 'dia', sonido: 'boti' });
  assert.equal(R.ponerRegalo(R.PUESTO_INICIAL, corona, 800), R.PUESTO_INICIAL, 'sin abrir no se pone');
  const ya = { sombrero: 'lentes', cielo: 'dia', sonido: 'boti' };
  assert.equal(R.ponerRegalo(ya, lentes, 800), ya, 'si ya está puesto no cambia nada');
  // si el récord baja (por ejemplo, al borrar los datos del juego), lo puesto que ya no vale vuelve a lo de inicio
  assert.deepEqual(R.puestoValido({ sombrero: 'lentes', cielo: 'algodon', sonido: 'campanas' }, 0), R.PUESTO_INICIAL);
});

test('cada cielo tiene sus 5 tramos de colores, de día a noche', () => {
  for (const r of R.regalosDe('cielo')) {
    const paletas = R.paletasDe(r.id);
    assert.equal(paletas.length, 5, r.id);
    for (const [arriba, abajo] of paletas) {
      assert.match(arriba, /^#[0-9a-f]{6}$/i, r.id);
      assert.match(abajo, /^#[0-9a-f]{6}$/i, r.id);
    }
  }
  assert.equal(R.paletasDe('no-existe'), R.paletasDe('dia'));
  assert.equal(R.paletasDe(null), R.paletasDe('dia'));
  assert.equal(R.paletasDe('__proto__'), R.paletasDe('dia'));
});

test('cada sonido trae 8 notas que existen como archivo', () => {
  const boti = leer('src/lib/boti.tsx');
  for (const r of R.regalosDe('sonido')) {
    const paquete = R.paqueteDe(r.id);
    if (r.id === 'boti') {
      assert.equal(paquete, null);
      continue;
    }
    const notas = S.PAQUETES_DE_NOTAS[paquete];
    assert.equal(notas?.length, 8, r.id);
    for (const nota of notas) {
      assert.ok(existsSync(new URL(`../assets/sonidos/${nota}.wav`, import.meta.url)), `falta ${nota}.wav`);
      assert.ok(boti.includes(`'${nota}'`) || boti.includes(`${nota}:`), `${nota} no está registrado en boti.tsx`);
    }
  }
});

test('notaDePaquete: el mismo lugar de la escala con otro instrumento, y nunca falla', () => {
  for (let racha = 0; racha < 40; racha++) {
    assert.equal(S.notaDePaquete(null, racha), S.notaDeRacha(racha));
    assert.equal(S.notaDePaquete('no-existe', racha), S.notaDeRacha(racha));
    assert.equal(S.notaDePaquete('__proto__', racha), S.notaDeRacha(racha));
    for (const p of Object.keys(S.PAQUETES_DE_NOTAS)) assert.ok(S.PAQUETES_DE_NOTAS[p].includes(S.notaDePaquete(p, racha)), `${p} ${racha}`);
  }
  assert.equal(S.notaDePaquete('arpa', 0), 'arpa1');
  assert.equal(S.notaDePaquete('arpa', 7), 'arpa8');
  assert.equal(S.notaDePaquete('arpa', 8), 'arpa7');
});

test('la app usa los regalitos: Boti, el juego, la pantalla y el perfil', () => {
  assert.ok(leer('src/ui/Boti.tsx').includes('useRegalitos'));
  assert.ok(leer('src/ui/Boti.tsx').includes('sombrero'));
  const juego = leer('src/app/juego.tsx');
  assert.ok(juego.includes('notaDePaquete') && juego.includes('paletasDe') && juego.includes('regalosNuevos'));
  assert.ok(leer('src/ui/BotiAjustes.tsx').includes("'/regalitos'"));
  assert.ok(/'regalitos'/.test(leer('src/app/_layout.tsx')), 'la pantalla debe poder verse sin cuenta, igual que el juego');
  assert.ok(existsSync(new URL('../src/app/regalitos.tsx', import.meta.url)));
  assert.ok(!existsSync(new URL('../src/app/vista-racha.tsx', import.meta.url)), 'la pantalla temporal de capturas no debe publicarse');
});
