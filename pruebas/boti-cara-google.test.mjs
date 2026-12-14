/**
 * Pruebas de dos arreglos del 12 de diciembre de 2026 (APK n.º 11):
 *  1. La cara de Boti ya no se deforma: después de un bostezo, la boca se quedaba aplastada y subida hasta los ojos.
 *  2. El regreso de Google (mercaboot://entrada-google?code=…) ya no abre la pantalla «No encontramos esa página» (la lupa verde).
 * Se corren con:  npm test   (Node 22.18 o más nuevo).
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';

register('./ayuda/extension-ts.mjs', import.meta.url);
const G = await import('../src/lib/retornoGoogle.ts');
const N = await import('../src/app/+native-intent.ts');

const leer = (r) => readFileSync(new URL('../' + r, import.meta.url), 'utf8');

/* ───────── la cara de Boti ───────── */

test('Boti: las capas de la cara llevan SIEMPRE su estilo animado (en Android, quitarlo dejaba la boca aplastada)', () => {
  const b = leer('src/ui/Boti.tsx');
  const inicio = b.indexOf('{/* cara: parpadea');
  // la cara termina donde empiezan los regalitos (moñito, lentes…) o, si no hay, donde empieza el sombrero
  const fin = b.indexOf('{/* regalito de la cabeza');
  assert.ok(inicio > 0 && fin > inicio && fin < b.indexOf('{/* sombrero, lupa'), 'no se encontró el bloque de la cara');
  const cara = b.slice(inicio, fin);
  // Ninguna capa de la cara agrega o quita su transformación según la emoción: ni «cond ? { transform… } : null» ni «null» en el estilo
  assert.doesNotMatch(cara, /\?\s*\{[^}]*transform/);
  assert.doesNotMatch(cara, /:\s*null/);
  assert.match(cara, /scaleY: parpadeo/, 'los ojos siguen parpadeando');
  assert.match(cara, /scaleY: bocaY/, 'la boca usa su propio valor (1 = normal)');
  assert.match(cara, /origen\(60, 78\)/, 'la boca se aplasta desde su propio centro, no desde el centro del cuadro');
});

test('Boti: la boca arranca en 1, el bostezo solo cambia ese número y al terminar siempre vuelve a 1', () => {
  const b = leer('src/ui/Boti.tsx');
  assert.match(b, /const bocaY = useState\(\(\) => new Animated\.Value\(1\)\)\[0\]/);
  const efecto = b.slice(b.indexOf('// Cuando empieza una emoción'), b.indexOf('// Cuando lo tocan'));
  assert.match(efecto, /emoTipo === 'bostezo'/);
  assert.match(efecto, /bocaY\.setValue\(0\.25\)/, 'el bostezo empieza con la boca casi cerrada');
  // Al limpiar (termina o se interrumpe la emoción) la boca queda en su tamaño normal
  const limpieza = efecto.slice(efecto.indexOf('return () => {'));
  assert.match(limpieza, /bostezo\?\.stop\(\)/);
  assert.match(limpieza, /bocaY\.setValue\(1\)/);
  assert.match(efecto, /\bbocaY\]\)/, 'bocaY está en las dependencias del efecto');
});

test('Boti: solo parpadea y mira de lado con ojos redondos (los de la pose o los de la emoción), y al dejar de hacerlo los valores vuelven a 0 y 1', () => {
  const b = leer('src/ui/Boti.tsx');
  assert.match(b, /const ojosVivos = \(emoCfg\?\.ojos \?\? ojos\) === 'abiertos' \|\| \(emoCfg\?\.ojos \?\? ojos\) === 'lupa'/);
  const efecto = b.slice(b.indexOf('const ojosVivos'), b.indexOf('// Movimientos propios de cada pose'));
  assert.match(efecto, /if \(!mueve \|\| !ojosVivos\) return;/);
  assert.match(efecto, /parpadeo\.setValue\(1\)/);
  assert.match(efecto, /mirada\.setValue\(0\)/);
  assert.match(efecto, /miradaY\.setValue\(0\)/);
});

test('Boti: ningún otro estilo animado de las capas se queda sin «transform» al cambiar de pose o de emoción', () => {
  const b = leer('src/ui/Boti.tsx');
  // Los estilos de los accesorios (gorro, sombrero, lupa, megáfono, fiesta) siempre traen opacidad y transformación
  const accesorios = b.slice(b.indexOf('let accFrente'), b.indexOf('if (sinObjeto) accFrente = null;'));
  const estilos = accesorios.match(/accEstilo = \{[^\n]*\};/g) ?? [];
  assert.equal(estilos.length, 5);
  for (const e of estilos) {
    assert.match(e, /opacity: entradaOp/, e);
    assert.match(e, /transform: \[/, e);
  }
});

/* ───────── el regreso de Google ───────── */

test('esRegresoDeGoogle: reconoce el regreso de Google a la app y ninguna otra dirección', () => {
  const si = [
    'mercaboot://entrada-google',
    'mercaboot://entrada-google?code=abcdef123456',
    'mercaboot://entrada-google?error=access_denied&error_description=El+usuario+cancel%C3%B3',
    'mercaboot://entrada-google#access_token=x',
    'mercaboot://entrada-google/',
    'mercaboot:///entrada-google?code=abcdef123456',
    '/entrada-google?code=abcdef123456',
    'entrada-google',
    'MERCABOOT://Entrada-Google?code=abcdef123456',
    '  mercaboot://entrada-google?code=abcdef123456  ',
    'exp://192.168.1.20:8081/--/entrada-google?code=abcdef123456',
  ];
  for (const s of si) assert.equal(G.esRegresoDeGoogle(s), true, s);
  const no = [
    '',
    '/',
    'mercaboot://',
    'mercaboot://negocio/abc',
    'mercaboot://negocio/entrada-google',
    'mercaboot://cliente',
    'mercaboot://entrada-google-otra',
    'mercaboot://entrada-googleX?code=1',
    'https://perezmigueljosedavid-eng.github.io/MercaBoot/?code=abcdef123456',
    'https://perezmigueljosedavid-eng.github.io/MercaBoot/entrada-google',
    'mercaboot://restablecer#access_token=x',
  ];
  for (const s of no) assert.equal(G.esRegresoDeGoogle(s), false, s);
});

test('+native-intent: el regreso de Google se ignora (null); si la app arranca por él, empieza en «/»; lo demás pasa igual', () => {
  assert.equal(typeof N.redirectSystemPath, 'function');
  const rg = 'mercaboot://entrada-google?code=abcdef123456';
  assert.equal(N.redirectSystemPath({ path: rg, initial: false }), null, 'con la app abierta no se abre ninguna pantalla');
  assert.equal(N.redirectSystemPath({ path: rg, initial: true }), '/', 'si la app arranca por ese enlace, va a la bienvenida');
  for (const p of ['mercaboot://negocio/abc', 'mercaboot://restablecer#access_token=x', '/cliente', 'mercaboot://pedido/12']) {
    assert.equal(N.redirectSystemPath({ path: p, initial: false }), p, p);
    assert.equal(N.redirectSystemPath({ path: p, initial: true }), p, p);
  }
  // Nunca lanza un error, aunque le manden algo raro
  for (const raro of [undefined, null, 5, {}]) assert.doesNotThrow(() => N.redirectSystemPath({ path: raro, initial: false }));
});

test('el regreso de Google no tiene pantalla propia (si existiera, el enrutador la abriría) y +native-intent existe', () => {
  assert.equal(existsSync(new URL('../src/app/+native-intent.ts', import.meta.url)), true);
  for (const f of ['entrada-google.tsx', 'entrada-google.ts', 'entrada-google/index.tsx']) {
    assert.equal(existsSync(new URL('../src/app/' + f, import.meta.url)), false, f);
  }
  const ni = leer('src/app/+native-intent.ts');
  assert.match(ni, /export function redirectSystemPath/);
  assert.match(ni, /esRegresoDeGoogle\(path\)/);
});

test('«Entrando…»: el botón avisa cuando la persona ya volvió de Google, y solo en el teléfono (la web recarga la página)', () => {
  const g = leer('src/lib/google.ts');
  assert.match(g, /export async function pedirSesionDeGoogle\(rol\?: Rol, alRegresar\?: \(\) => void\)/);
  const nativo = g.slice(g.indexOf('export async function pedirSesionDeGoogle'));
  assert.ok(nativo.indexOf("if (r.type !== 'success')") < nativo.indexOf('alRegresar?.()'), 'solo avisa si la persona sí volvió con la cuenta');
  assert.ok(nativo.indexOf('alRegresar?.()') < nativo.indexOf('exchangeCodeForSession'), 'avisa antes de cambiar el código por la sesión');
  const s = leer('src/store.tsx');
  assert.match(s, /entrarConGoogle: \(rol\?: Rol, alRegresar\?: \(\) => void\) => Promise<string \| null>/);
  assert.match(s, /pedirSesionDeGoogle\(rol, alRegresar\)/);
  const bt = leer('src/ui/BotonGoogle.tsx');
  assert.match(bt, /entrarConGoogle\(rol, \(\) => setEntrando\(true\)\)/);
  assert.match(bt, /entrando \? 'Entrando…' : 'Abriendo Google…'/);
});
