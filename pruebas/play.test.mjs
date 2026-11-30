/**
 * Pruebas automáticas de lo que hace falta para publicar en Google Play: la firma de subida, la revisión de páginas de 16 KB,
 * la revisión de permisos y el flujo que arma el AAB.
 * Se corren con:  npm test   (necesita Node 22.18 o más nuevo; GitHub las corre solo en cada subida).
 *
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const raiz = (ruta) => new URL(`../${ruta}`, import.meta.url);
const leer = (ruta) => readFileSync(raiz(ruta), 'utf8');

const { aplicarFirmaDeSubida, VARIABLES, ALIAS_POR_OMISION } = require('../plugins/con-firma-de-subida.js');
const { revisarElf, revisarArchivo } = require('../scripts/revisar-16kb.cjs');

/* ───────── la firma de subida (plugin de Expo) ───────── */

const GRADLE = leer('pruebas/ejemplos/build.gradle.ejemplo');

test('plugin: agrega la firma «release» y la versión de tienda la usa; la de prueba (debug) sigue igual', () => {
  const g = aplicarFirmaDeSubida(GRADLE);
  assert.notEqual(g, GRADLE);
  // La firma nueva lee todo de variables de entorno
  assert.match(g, /signingConfigs\s*\{\s*\n\s*release\s*\{/);
  assert.ok(g.includes(`storeFile file(System.getenv("${VARIABLES.archivo}"))`));
  assert.ok(g.includes(`storePassword System.getenv("${VARIABLES.clave}")`));
  assert.ok(g.includes(`keyPassword System.getenv("${VARIABLES.clave}")`));
  assert.ok(g.includes(`keyAlias System.getenv("${VARIABLES.alias}") ?: "${ALIAS_POR_OMISION}"`));
  // buildTypes: debug conserva su firma, release usa la nueva
  const debug = g.match(/buildTypes\s*\{\s*\n\s*debug\s*\{[^}]*\}/)?.[0] ?? '';
  assert.match(debug, /signingConfig signingConfigs\.debug/);
  const release = g.match(/buildTypes\s*\{[\s\S]*?\n\s{8}(release\s*\{[^}]*\})/)?.[1] ?? '';
  assert.ok(release.length > 20, 'no se encontró el bloque release de buildTypes');
  assert.match(release, /signingConfig signingConfigs\.release/);
  assert.doesNotMatch(release, /signingConfigs\.debug/);
  // La llave de prueba de Android sigue existiendo (para «debug»)
  assert.match(g, /keyAlias 'androiddebugkey'/);
});

test('plugin: no cambia nada si ya estaba puesto (se puede correr dos veces)', () => {
  const una = aplicarFirmaDeSubida(GRADLE);
  assert.equal(aplicarFirmaDeSubida(una), una);
});

test('plugin: si la plantilla de Expo cambia, se detiene con un error claro (no entrega un AAB con la llave de prueba)', () => {
  assert.throws(() => aplicarFirmaDeSubida('android { }'), /no encontré «signingConfigs/);
  const sinRelease = GRADLE.replace(/signingConfig signingConfigs\.debug(\s*\n\s*def enableShrinkResources)/, 'signingConfig null$1');
  assert.notEqual(sinRelease, GRADLE);
  assert.throws(() => aplicarFirmaDeSubida(sinRelease), /buildTypes → release/);
});

test('plugin: sin la variable de entorno no toca nada, y el texto del plugin nunca trae una clave escrita', () => {
  const plugin = require('../plugins/con-firma-de-subida.js');
  const configuracion = { name: 'x' };
  const antes = process.env[VARIABLES.archivo];
  delete process.env[VARIABLES.archivo];
  try {
    assert.equal(plugin(configuracion), configuracion, 'sin variable devuelve la misma configuración');
  } finally {
    if (antes !== undefined) process.env[VARIABLES.archivo] = antes;
  }
  const texto = leer('plugins/con-firma-de-subida.js');
  assert.doesNotMatch(texto, /storePassword\s+['"][^'"]/, 'la clave no debe escribirse en el plugin');
});

test('app.json: usa el plugin, bloquea el permiso de dibujar sobre otras apps y apunta a un versionCode mayor que el del APK anterior', () => {
  const app = JSON.parse(leer('app.json')).expo;
  assert.ok(app.plugins.includes('./plugins/con-firma-de-subida.js'));
  assert.deepEqual(app.android.blockedPermissions, ['android.permission.SYSTEM_ALERT_WINDOW']);
  assert.equal(app.android.package, 'com.mercaboot.v2');
  assert.ok(app.android.versionCode >= 9, 'el APK con avisos fue versionCode 8');
});

/* ───────── páginas de 16 KB ───────── */

/** Un archivo ELF de 64 bits (little endian) con un segmento «PT_LOAD» por cada alineación dada. */
function elf64(alineaciones, { maquina = 0xb7 } = {}) {
  const phoff = 64;
  const phentsize = 56;
  const b = Buffer.alloc(phoff + phentsize * alineaciones.length);
  Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1]).copy(b, 0);
  b.writeUInt16LE(3, 0x10); // ET_DYN
  b.writeUInt16LE(maquina, 0x12);
  b.writeBigUInt64LE(BigInt(phoff), 0x20);
  b.writeUInt16LE(64, 0x34);
  b.writeUInt16LE(phentsize, 0x36);
  b.writeUInt16LE(alineaciones.length, 0x38);
  alineaciones.forEach((a, i) => {
    const o = phoff + i * phentsize;
    b.writeUInt32LE(1, o); // PT_LOAD
    b.writeBigUInt64LE(BigInt(i * 0x4000), o + 8);
    b.writeBigUInt64LE(BigInt(i * 0x4000), o + 16);
    b.writeBigUInt64LE(BigInt(a), o + 48);
  });
  return b;
}

/** Un ELF de 32 bits con un segmento «PT_LOAD». */
function elf32(alineacion) {
  const b = Buffer.alloc(52 + 32);
  Buffer.from([0x7f, 0x45, 0x4c, 0x46, 1, 1, 1]).copy(b, 0);
  b.writeUInt32LE(52, 0x1c);
  b.writeUInt16LE(32, 0x2a);
  b.writeUInt16LE(1, 0x2c);
  b.writeUInt32LE(1, 52);
  b.writeUInt32LE(alineacion, 52 + 28);
  return b;
}

test('16 KB: una biblioteca de 64 bits alineada a 16 KB (o más) pasa', () => {
  assert.deepEqual(revisarElf(elf64([0x4000, 0x4000])), { ok: true, alineacion: 16384, bits: 64 });
  assert.equal(revisarElf(elf64([0x10000])).ok, true, '64 KB también sirve');
});

test('16 KB: una biblioteca de 64 bits alineada a 4 KB NO pasa (basta un segmento mal alineado)', () => {
  const r = revisarElf(elf64([0x4000, 0x1000]));
  assert.equal(r.ok, false);
  assert.equal(r.alineacion, 4096);
  assert.match(r.motivo, /4096/);
  assert.equal(revisarElf(elf64([0])).ok, false, 'alineación 0 tampoco');
});

test('16 KB: reconoce las de 32 bits y rechaza lo que no es un ELF o está incompleto', () => {
  assert.deepEqual(revisarElf(elf32(0x1000)).bits, 32);
  assert.equal(revisarElf(elf32(0x1000)).ok, false);
  assert.equal(revisarElf(Buffer.from('esto no es una biblioteca')).ok, false);
  assert.equal(revisarElf(Buffer.alloc(10)).ok, false);
  const cortado = elf64([0x4000, 0x4000]).subarray(0, 100);
  assert.equal(revisarElf(cortado).ok, false, 'tabla de segmentos incompleta');
});

const hayZip = spawnSync('zip', ['-v'], { stdio: 'ignore' }).status === 0 && spawnSync('unzip', ['-v'], { stdio: 'ignore' }).status === 0;

test('16 KB: revisa un APK/AAB completo (solo las de 64 bits cuentan)', { skip: !hayZip && 'no hay zip/unzip en esta computadora' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'mercaboot-16kb-'));
  try {
    const armar = (nombre, archivos) => {
      const carpeta = join(dir, nombre + '-contenido');
      for (const [ruta, datos] of Object.entries(archivos)) {
        const destino = join(carpeta, ruta);
        spawnSync('mkdir', ['-p', join(destino, '..')]);
        writeFileSync(destino, datos);
      }
      const zip = join(dir, nombre);
      const r = spawnSync('zip', ['-q', '-r', zip, '.'], { cwd: carpeta });
      assert.equal(r.status, 0);
      return zip;
    };
    const bien = armar('bien.aab', { 'base/lib/arm64-v8a/libuno.so': elf64([0x4000]), 'base/lib/armeabi-v7a/libuno.so': elf32(0x1000), 'base/manifest/AndroidManifest.xml': 'x' });
    const r1 = revisarArchivo(bien);
    assert.deepEqual(r1.errores, [], 'las de 32 bits mal alineadas no cuentan');
    assert.equal(r1.avisos.length, 1);

    const mal = armar('mal.apk', { 'lib/arm64-v8a/libuno.so': elf64([0x4000]), 'lib/arm64-v8a/libdos.so': elf64([0x1000]) });
    const r2 = revisarArchivo(mal);
    assert.equal(r2.errores.length, 1);
    assert.match(r2.errores[0], /libdos\.so/);

    const sin64 = armar('sin64.apk', { 'lib/armeabi-v7a/libuno.so': elf32(0x4000) });
    assert.match(revisarArchivo(sin64).errores.join(' '), /64 bits/);

    const vacio = armar('vacio.apk', { 'classes.dex': 'x' });
    assert.match(revisarArchivo(vacio).errores.join(' '), /ninguna biblioteca/);

    // Y el programa de línea de comandos termina con error cuando algo está mal alineado
    const cli = spawnSync(process.execPath, [join(raiz('scripts/revisar-16kb.cjs').pathname), mal], { encoding: 'utf8' });
    assert.equal(cli.status, 1);
    const cliBien = spawnSync(process.execPath, [join(raiz('scripts/revisar-16kb.cjs').pathname), bien], { encoding: 'utf8' });
    assert.equal(cliBien.status, 0, cliBien.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/* ───────── permisos ───────── */

function revisarPermisos(manifiesto) {
  const dir = mkdtempSync(join(tmpdir(), 'mercaboot-permisos-'));
  try {
    const archivo = join(dir, 'AndroidManifest.xml');
    writeFileSync(archivo, manifiesto);
    return spawnSync(process.execPath, [raiz('scripts/revisar-permisos.cjs').pathname, archivo], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const BASICOS = ['CAMERA', 'INTERNET', 'ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION']
  .map((p) => `<uses-permission android:name="android.permission.${p}"/>`)
  .join('\n');

test('permisos: pasa con lo necesario y con «dibujar sobre otras apps» bloqueado', () => {
  const r = revisarPermisos(`<manifest>${BASICOS}\n<uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" tools:node="remove"/></manifest>`);
  assert.equal(r.status, 0, r.stderr);
});

test('permisos: se detiene si la app pide dibujar sobre otras apps u otros permisos que Google Play restringe', () => {
  for (const permiso of ['SYSTEM_ALERT_WINDOW', 'RECORD_AUDIO', 'READ_SMS', 'ACCESS_BACKGROUND_LOCATION', 'MANAGE_EXTERNAL_STORAGE', 'QUERY_ALL_PACKAGES']) {
    const r = revisarPermisos(`<manifest>${BASICOS}\n<uses-permission android:name="android.permission.${permiso}"/></manifest>`);
    assert.equal(r.status, 1, `${permiso} debería detener la compilación`);
    assert.match(r.stderr, new RegExp(permiso));
  }
});

test('permisos: se detiene si falta la cámara', () => {
  const r = revisarPermisos(`<manifest><uses-permission android:name="android.permission.INTERNET"/></manifest>`);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /CAMERA/);
});

/* ───────── el flujo que arma el AAB ───────── */

const FLUJO = leer('.github/workflows/build-aab.yml');

test('flujo del AAB: se dispara con disparador-aab.txt y ese archivo existe', () => {
  assert.match(FLUJO, /push:\s*\n\s*paths: \[disparador-aab\.txt\]/);
  assert.ok(leer('disparador-aab.txt').length > 20);
  assert.match(FLUJO, /group: build-aab-v2/, 'no comparte la fila del flujo del APK');
});

test('flujo del AAB: usa los mismos nombres de variables y alias que el plugin y el programa de la llave', () => {
  for (const v of [VARIABLES.archivo, VARIABLES.alias]) assert.ok(FLUJO.includes(v), `el flujo no usa ${v}`);
  assert.ok(FLUJO.includes(VARIABLES.clave));
  assert.ok(FLUJO.includes(`alias="${ALIAS_POR_OMISION}"`));
  assert.ok(FLUJO.includes('ANDROID_KEYSTORE_BASE64') && FLUJO.includes('ANDROID_KEYSTORE_PASSWORD'));
  const ps1 = leer('scripts/crear-llave-de-subida.ps1');
  assert.ok(ps1.includes(`$Alias = '${ALIAS_POR_OMISION}'`));
  assert.ok(ps1.includes('ANDROID_KEYSTORE_BASE64') && ps1.includes('ANDROID_KEYSTORE_PASSWORD'));
});

test('flujo del AAB: nunca imprime la clave y solo el paso que compila la recibe', () => {
  const lineas = FLUJO.split('\n');
  const conClave = lineas.filter((l) => /\becho\b/.test(l) && /(KS_CLAVE|MERCABOOT_LLAVE_CLAVE|\$clave|\$\{clave)/.test(l));
  assert.deepEqual(conClave.map((l) => l.trim()), ['echo "::add-mask::$clave"'], 'solo se enmascara; nunca se imprime');
  assert.doesNotMatch(FLUJO, /set -x|xtrace/);
  // «GITHUB_ENV» solo lleva el archivo y el alias (que no son secretos)
  const bloqueEnv = FLUJO.match(/\{\s*\n((?:\s*echo "[^\n]*\n)+)\s*\} >> "\$GITHUB_ENV"/)?.[1] ?? '';
  assert.ok(bloqueEnv.includes('MERCABOOT_LLAVE_ARCHIVO') && bloqueEnv.includes('MERCABOOT_LLAVE_ALIAS'));
  assert.ok(!bloqueEnv.includes('CLAVE'), 'la clave no debe ir a GITHUB_ENV (la verían los programas de npm install)');
  // La clave real solo se lee de secrets en el paso «Compilar el AAB»
  const pasoCompilar = FLUJO.slice(FLUJO.indexOf('- name: Compilar el AAB'), FLUJO.indexOf('- name: Poner nombres'));
  assert.match(pasoCompilar, /MERCABOOT_LLAVE_CLAVE: \$\{\{ steps\.llave\.outputs\.tipo == 'real' && secrets\.ANDROID_KEYSTORE_PASSWORD/);
  const fuera = FLUJO.replace(pasoCompilar, '');
  assert.equal((fuera.match(/secrets\.ANDROID_KEYSTORE_PASSWORD/g) ?? []).length, 1, 'fuera de ese paso solo la lee el paso que valida la llave');
});

test('flujo del AAB: no se publica en Releases y revisa firma, versión de Android, permisos y 16 KB antes de entregar', () => {
  assert.doesNotMatch(FLUJO, /gh release/);
  for (const texto of ['revisar-permisos.cjs --apk', 'revisar-16kb.cjs', 'Android Debug', 'targetSdk', '-lt 36', 'com.mercaboot.v2', 'signingConfigs.release', 'if-no-files-found: error']) {
    assert.ok(FLUJO.includes(texto), `falta: ${texto}`);
  }
  assert.match(FLUJO, /PRUEBA-NO-SUBIR-a-Google-Play-aab/, 'la autoprueba tiene un nombre que avisa que no se sube');
  assert.match(FLUJO, /bundleRelease assembleRelease/);
});

/* ───────── el programa que crea la llave en Windows ───────── */

test('programa de la llave: nunca pasa la clave por la línea de comandos ni la guarda en un archivo', () => {
  const ps1 = leer('scripts/crear-llave-de-subida.ps1');
  assert.ok(ps1.includes('-storepass:env MERCABOOT_CLAVE_TEMPORAL') && ps1.includes('-keypass:env MERCABOOT_CLAVE_TEMPORAL'));
  assert.doesNotMatch(ps1, /-storepass\s+\$/);
  assert.doesNotMatch(ps1, /-keypass\s+\$/);
  assert.doesNotMatch(ps1, /(Out-File|Set-Content|Add-Content|\.WriteAllText)[^\n]*\$clave/);
  assert.match(ps1, /-AsSecureString/, 'la clave se pide sin mostrarla');
  assert.match(ps1, /-validity 10000/, 'Google Play pide que la llave dure hasta 2033 o más');
  assert.match(ps1, /-keysize 2048/);
  assert.match(ps1, /No voy a reemplazarla/, 'nunca sobrescribe una llave existente');
});

test('programa de la llave: el .ps1 va en UTF-8 con BOM y el .bat con saltos de línea de Windows (si no, se ven mal los acentos)', () => {
  const ps1 = readFileSync(raiz('scripts/crear-llave-de-subida.ps1'));
  assert.deepEqual([...ps1.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const bat = readFileSync(raiz('scripts/crear-llave-de-subida.bat'), 'utf8');
  assert.ok(bat.includes('\r\n') && !/[^\r]\n/.test(bat), 'todo el .bat con CRLF');
  assert.match(bat, /crear-llave-de-subida\.ps1/);
  assert.match(leer('.gitattributes'), /\*\.bat text eol=crlf/);
});

test('el repositorio nunca guarda llaves: .gitignore ya excluye .jks, .p12 y .key', () => {
  const g = leer('.gitignore');
  for (const ext of ['*.jks', '*.p12', '*.key']) assert.ok(g.includes(ext), ext);
});
