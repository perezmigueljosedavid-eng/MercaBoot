/**
 * Pruebas de la firma del APK (flujo .github/workflows/build-apk.yml).
 * Autor: José David Pérez Miguel
 *
 * Con los secretos de la llave propia el APK sale firmado con ella (y no con la llave de pruebas de Android, de la que Play Protect
 * desconfía); sin los secretos todo sigue como antes. La clave jamás se imprime ni se comparte con los pasos que no la necesitan.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const flujo = readFileSync(new URL('../.github/workflows/build-apk.yml', import.meta.url), 'utf8');

test('el APK se firma con la llave propia si existen los secretos, y si no, sigue como antes', () => {
  assert.match(flujo, /secrets\.ANDROID_KEYSTORE_BASE64/);
  assert.match(flujo, /secrets\.ANDROID_KEYSTORE_PASSWORD/);
  assert.match(flujo, /if \[ -n "\$KS_B64" \] && \[ -n "\$KS_CLAVE" \]/);
  // sin secretos NO se detiene: avisa y sigue con la llave de pruebas
  const paso = flujo.slice(flujo.indexOf('id: llave'), flujo.indexOf('Aceptar las licencias de Android'));
  const sinSecretos = paso.split('\n          else\n')[1].split('\n          fi\n')[0];
  assert.match(sinSecretos, /tipo=pruebas/);
  assert.doesNotMatch(sinSecretos, /exit 1/);
});

test('la llave se prepara ANTES de generar el proyecto y la clave solo la recibe el paso que compila', () => {
  const iLlave = flujo.indexOf('id: llave');
  const iPrebuild = flujo.indexOf('id: prebuild');
  const iGradle = flujo.indexOf('id: gradle');
  assert.ok(iLlave > 0 && iLlave < iPrebuild && iPrebuild < iGradle);
  const claves = [...flujo.matchAll(/MERCABOOT_LLAVE_CLAVE:/g)];
  assert.equal(claves.length, 1, 'la clave solo se pasa a un paso');
  assert.ok(claves[0].index > iGradle);
  // el archivo y el alias van a GITHUB_ENV; la clave no
  assert.doesNotMatch(flujo, /MERCABOOT_LLAVE_CLAVE=.*GITHUB_ENV/);
  assert.doesNotMatch(flujo, /echo[^\n]*\$KS_CLAVE/);
  assert.doesNotMatch(flujo, /echo[^\n]*\$MERCABOOT_LLAVE_CLAVE/);
});

test('con llave propia se comprueba el proyecto y el APK antes de publicar (que no sea la llave de pruebas)', () => {
  assert.match(flujo, /name: Comprobar que el proyecto quedó con la firma propia/);
  assert.match(flujo, /signingConfigs\.release/);
  const iFirma = flujo.indexOf('id: firma-apk');
  const iPublicar = flujo.indexOf('id: release');
  assert.ok(iFirma > 0 && iFirma < iPublicar, 'la firma se comprueba antes de publicar');
  assert.match(flujo, /grep -q "CN=Android Debug" firma-apk\.txt/);
  assert.match(flujo, /No se publica/);
});

test('las notas del release dicen con qué se firmó y avisan del conflicto de la primera vez', () => {
  assert.match(flujo, /Firma: \$\{FIRMA\}/);
  assert.match(flujo, /desinstálala una sola vez/);
});
