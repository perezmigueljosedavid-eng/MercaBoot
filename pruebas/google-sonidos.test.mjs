/**
 * Pruebas de: sonidos de Boti prendidos por defecto y los sonidos nuevos, entrar con Google y la autoría a nombre de David.
 * Se corren con:  npm test   (Node 22.18 o más nuevo).
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';

register('./ayuda/extension-ts.mjs', import.meta.url);
const { leerRetornoGoogle } = await import('../src/lib/retornoGoogle.ts');
const { CICLO_SALUDO, NOTAS_JUEGO, SONIDOS_CUTE, SONIDOS_EMOCIONES_NUEVAS, SONIDOS_ENTORNO, SONIDOS_JUEGO, SONIDOS_VARIOS, notaDeRacha, sonidoDeToque } = await import('../src/lib/sonidosBoti.ts');

const leer = (r) => readFileSync(new URL('../' + r, import.meta.url), 'utf8');
const BOTI = leer('src/lib/boti.tsx');

/* ───────── sonidos de Boti ───────── */
test('Boti hace sonidos por defecto (la persona los apaga si quiere)', () => {
  assert.match(BOTI, /const POR_DEFECTO: AjustesBoti = \{ activo: true, compania: true, sonidos: true, consejos: true \}/);
});

test('cada sonido del tipo SonidoBoti tiene su archivo .wav válido (mono, 16 bits, 22 050 Hz, suave y sin chasquidos)', () => {
  const tipo = BOTI.slice(BOTI.indexOf('export type SonidoBoti'), BOTI.indexOf('/** Los sonidos van guardados'));
  const nombres = [...tipo.matchAll(/'([a-z0-9]+)'/g)].map((m) => m[1]);
  assert.ok(nombres.length >= 55, 'deben estar los 31 de antes y los 24 nuevos (entorno y juego)');
  for (const n of nombres) {
    assert.ok(BOTI.includes(`${n}: require('../../assets/sonidos/${n}.wav')`), `${n} no está en ARCHIVOS`);
    const ruta = `assets/sonidos/${n}.wav`;
    assert.ok(existsSync(ruta), `falta ${ruta}`);
    const b = readFileSync(ruta);
    assert.equal(b.toString('ascii', 0, 4), 'RIFF');
    assert.equal(b.readUInt16LE(22), 1, `${n}: debe ser mono`);
    assert.equal(b.readUInt32LE(24), 22050, `${n}: debe ir a 22 050 Hz`);
    assert.equal(b.readUInt16LE(34), 16, `${n}: debe ser de 16 bits`);
    const datos = b.subarray(44);
    let pico = 0;
    for (let i = 0; i + 1 < datos.length; i += 2) pico = Math.max(pico, Math.abs(datos.readInt16LE(i)));
    assert.ok(pico < 0.95 * 32767, `${n} se satura`);
    if ([...SONIDOS_CUTE, ...SONIDOS_ENTORNO, ...NOTAS_JUEGO, ...SONIDOS_JUEGO, ...SONIDOS_VARIOS, ...SONIDOS_EMOCIONES_NUEVAS].includes(n)) assert.ok(pico >= 0.4 * 32767 && pico <= 0.8 * 32767, `${n} debe sonar suave pero que se escuche`);
    assert.ok(Math.abs(datos.readInt16LE(0)) < 800 && Math.abs(datos.readInt16LE(datos.length - 2)) < 800, `${n} empieza o termina con chasquido`);
  }
});

test('los 8 sonidos nuevos existen y están en la lista de sonidos «cute»', () => {
  assert.deepEqual([...SONIDOS_CUTE].sort(), ['arcoiris', 'burbuja', 'cajita', 'campanita', 'corazon', 'estrella', 'gotita', 'marimba']);
  for (const n of SONIDOS_CUTE) assert.ok(existsSync(`assets/sonidos/${n}.wav`), n);
});

test('al saludar, cada toque suena distinto y mezcla los sonidos de siempre con los nuevos', () => {
  const seguidos = Array.from({ length: CICLO_SALUDO.length }, (_, i) => sonidoDeToque({ dormido: false, saludando: true, toques: i + 1, sonidoPose: 'hola' }));
  assert.equal(new Set(seguidos).size, CICLO_SALUDO.length, 'no se repite dentro de una vuelta');
  assert.ok(CICLO_SALUDO.length >= 16, 'una vuelta larga: tarda en repetirse');
  assert.equal(seguidos[0], 'toque');
  assert.ok(seguidos.includes('risa'), 'conserva los de siempre');
  assert.ok(seguidos.some((s) => SONIDOS_CUTE.includes(s)), 'trae sonidos nuevos');
  // da la vuelta sin romperse
  assert.equal(sonidoDeToque({ dormido: false, saludando: true, toques: CICLO_SALUDO.length + 1, sonidoPose: 'hola' }), 'toque');
});

test('dormido solo suena a dormir; con un objeto puesto suena lo suyo y un toque sí y otro no un sonido distinto', () => {
  assert.equal(sonidoDeToque({ dormido: true, saludando: true, toques: 5, sonidoPose: 'hola' }), 'dormir');
  const sonidos = Array.from({ length: 40 }, (_, i) => sonidoDeToque({ dormido: false, saludando: false, toques: i + 1, sonidoPose: 'lupa' }));
  assert.equal(sonidos.filter((s) => s === 'lupa').length, 20, 'la mitad de los toques suena su objeto');
  const extras = sonidos.filter((s) => s !== 'lupa');
  assert.ok(extras.every((s, i) => i === 0 || s !== extras[i - 1]), 'los extra no se repiten seguidos');
  assert.ok(new Set(extras).size >= 12, 'hay mucha variedad: ' + new Set(extras).size);
  assert.ok(extras.some((s) => SONIDOS_CUTE.includes(s)) && extras.some((s) => SONIDOS_VARIOS.includes(s)), 'mezcla los de siempre con los nuevos');
});

test('los 20 sonidos de variedad existen, están en el generador y en la lista de Boti', () => {
  const py = readFileSync('scripts/generar-sonidos-boti.py', 'utf8');
  const tipos = readFileSync('src/lib/boti.tsx', 'utf8');
  assert.equal(SONIDOS_VARIOS.length + SONIDOS_EMOCIONES_NUEVAS.length, 20);
  for (const n of [...SONIDOS_VARIOS, ...SONIDOS_EMOCIONES_NUEVAS]) {
    assert.ok(existsSync(`assets/sonidos/${n}.wav`), `${n}.wav`);
    assert.ok(py.includes(`'${n}': `), `${n} no está en el generador`);
    assert.ok(tipos.includes(`| '${n}'`) && tipos.includes(`${n}: require('../../assets/sonidos/${n}.wav')`), `${n} no está en boti.tsx`);
  }
});

/* ───────── entrar con Google ───────── */
test('leerRetornoGoogle: toma el código de un solo uso con el que regresa Google', () => {
  assert.deepEqual(leerRetornoGoogle('mercaboot://entrada-google?code=abc123XYZ-_.~456'), { ok: true, codigo: 'abc123XYZ-_.~456' });
});

test('leerRetornoGoogle: nunca acepta una sesión ya hecha en la dirección (solo el código del flujo seguro)', () => {
  const r = leerRetornoGoogle('mercaboot://entrada-google#access_token=AAA&expires_in=3600&refresh_token=BBB&token_type=bearer');
  assert.equal(r.ok, false);
  assert.equal(leerRetornoGoogle('mercaboot://entrada-google?code=corto').ok, false);
  assert.equal(leerRetornoGoogle('mercaboot://entrada-google?code=' + 'a'.repeat(400)).ok, false);
  assert.equal(leerRetornoGoogle('mercaboot://entrada-google?code=abc<script>123').ok, false);
});

test('leerRetornoGoogle: cancelar no es un error; lo demás sí avisa', () => {
  const cancelo = leerRetornoGoogle('mercaboot://entrada-google?error=access_denied&error_description=User+denied');
  assert.equal(cancelo.ok, false);
  assert.equal(cancelo.cancelado, true);
  const falla = leerRetornoGoogle('mercaboot://entrada-google?error=server_error&error_description=Unable+to+exchange');
  assert.equal(falla.ok, false);
  assert.equal(falla.cancelado, false);
  assert.match(falla.texto, /Unable to exchange/);
  const enFragmento = leerRetornoGoogle('mercaboot://entrada-google#error=access_denied');
  assert.equal(enFragmento.cancelado, true);
  const vacia = leerRetornoGoogle('mercaboot://entrada-google');
  assert.equal(vacia.ok, false);
  assert.equal(vacia.cancelado, false);
});

test('el botón de Google está donde se crea la cuenta (cliente o comerciante) y donde se inicia sesión', () => {
  const tipo = leer('src/app/tipo-cuenta.tsx');
  assert.match(tipo, /<BotonGoogle rol=\{rol\} \/>/);
  assert.match(leer('src/app/iniciar-sesion.tsx'), /<BotonGoogle \/>/);
  const boton = leer('src/ui/BotonGoogle.tsx');
  assert.match(boton, /router\.replace\('\/abrir-negocio'\)/, 'un comerciante nuevo termina registrando su negocio');
  assert.match(boton, /reglas de la comunidad/, 'avisa de las reglas de la comunidad');
  assert.match(boton, /política de privacidad/);
});

test('entrar con Google usa Supabase y regresa a la app por mercaboot://', () => {
  const g = leer('src/lib/google.ts');
  assert.match(g, /signInWithOAuth\(\{\s*provider: 'google'/);
  assert.match(g, /skipBrowserRedirect: true/);
  assert.match(g, /flowType: 'pkce'/, 'el regreso a la app usa PKCE: el código solo sirve con el secreto que está en la memoria de la app');
  assert.match(g, /persistSession: false/, 'el cliente de la entrada no guarda nada en disco');
  assert.match(g, /exchangeCodeForSession/);
  assert.match(g, /openAuthSessionAsync/);
  assert.equal(JSON.parse(leer('app.json')).expo.scheme, 'mercaboot');
  assert.match(leer('docs/GOOGLE.md'), /mercaboot:\/\/entrada-google/, 'la guía debe pedir agregar la misma dirección en Supabase');
  assert.match(leer('docs/GOOGLE.md'), /osvcnthsulwjyisfhsny\.supabase\.co\/auth\/v1\/callback/);
  assert.ok(JSON.parse(leer('package.json')).dependencies['expo-web-browser']);
  assert.match(leer('src/store.tsx'), /entrarConGoogle/);
});

test('la base de datos usa el nombre de Google al crear el perfil, solo agregando (sin DROP ni TRUNCATE)', () => {
  const parte = leer('supabase/actualizacion-v2-google.sql');
  assert.match(parte, /'full_name'/);
  assert.match(parte, /create or replace function public\.nueva_cuenta\(\)/);
  assert.doesNotMatch(parte.replace(/--[^\n]*/g, ' '), /\b(drop|truncate)\b/i);
  const todo = leer('supabase/actualizacion-v2-todo.sql');
  assert.ok(todo.includes("new.raw_user_meta_data ->> 'full_name'"), 'falta en actualizacion-v2-todo.sql: corre node scripts/armar-sql-v2.cjs');
});

/* ───────── autoría ───────── */
test('los derechos de autor de los cambios nuevos son a nombre de José David Pérez Miguel', () => {
  const licencia = leer('LICENSE');
  assert.match(licencia, /Titular de los derechos de autor[^]*José David Pérez Miguel/);
  assert.match(licencia, /11 de diciembre de\s+2026/);
  assert.match(licencia, /únicamente a nombre de José David Pérez Miguel/);
  assert.match(leer('README.md'), /únicamente a su nombre/);
  for (const f of ['src/lib/google.ts', 'src/lib/retornoGoogle.ts', 'src/lib/sonidosBoti.ts', 'src/ui/BotonGoogle.tsx', 'scripts/generar-sonidos-boti.py', 'supabase/actualizacion-v2-google.sql', 'docs/GOOGLE.md']) {
    assert.match(leer(f), /Autor: José David Pérez Miguel/, `${f} debe decir quién es el autor`);
    assert.doesNotMatch(leer(f), /Claude|Anthropic/i, `${f} no debe nombrar a otro autor`);
  }
});

test('los sonidos del entorno y del juego existen, están en el tipo y no se repiten entre grupos', () => {
  const todos = [...SONIDOS_ENTORNO, ...NOTAS_JUEGO, ...SONIDOS_JUEGO];
  assert.equal(todos.length, 24);
  assert.equal(new Set(todos).size, 24, 'ningún nombre repetido');
  for (const n of todos) {
    assert.ok(existsSync(`assets/sonidos/${n}.wav`), n);
    assert.ok(BOTI.includes(`| '${n}'`), `${n} no está en el tipo SonidoBoti`);
  }
});

test('notaDeRacha: cada atrapada suena más alto, llega a la nota más aguda y baja y sube otra vez sin repetirse', () => {
  const sube = Array.from({ length: 8 }, (_, i) => notaDeRacha(i));
  assert.deepEqual(sube, NOTAS_JUEGO);
  assert.equal(notaDeRacha(8), 'nota7', 'después de la más aguda baja');
  assert.equal(notaDeRacha(13), 'nota2');
  assert.equal(notaDeRacha(14), 'nota1', 'y vuelve a empezar');
  for (let i = 0; i < 60; i++) assert.notEqual(notaDeRacha(i), notaDeRacha(i + 1), 'nunca la misma nota dos veces seguidas');
  assert.equal(notaDeRacha(-3), 'nota1');
  assert.equal(notaDeRacha(2.9), 'nota3');
});

test('el generador de sonidos crea todos los archivos que usa la app (y la revisión del generador pasa)', () => {
  const py = leer('scripts/generar-sonidos-boti.py');
  for (const n of [...SONIDOS_ENTORNO, ...SONIDOS_JUEGO]) assert.ok(py.includes(`'${n}': `), `${n} no está en el generador`);
  assert.match(py, /'nota\{i \+ 1\}'/);
});
