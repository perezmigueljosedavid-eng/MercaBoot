/**
 * El nombre de la app es solo «Mercaboot»: debajo del ícono, en «Acerca de», en el archivo del APK y en el título del Release.
 * Nunca lleva número ni palabras de versión («Mercaboot 2», «versión 3», «sin voz»…).
 * Se corren con:  npm test   (Node 22.18 o más nuevo).
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const leer = (r) => readFileSync(new URL('../' + r, import.meta.url), 'utf8');

test('el nombre que se ve debajo del ícono en Android (y en la tienda) es solo «Mercaboot»', () => {
  const app = JSON.parse(leer('app.json')).expo;
  assert.equal(app.name, 'Mercaboot');
  // el identificador interno NO cambia: así la APK nueva se instala encima de la anterior sin perder cuentas ni datos
  assert.equal(app.android.package, 'com.mercaboot.v2');
  assert.equal(JSON.parse(leer('public/manifest.json')).name, 'Mercaboot');
});

test('«Acerca de» muestra el nombre sin número de versión pegado', () => {
  const t = leer('src/app/acerca-de.tsx');
  assert.doesNotMatch(t, /«Mercaboot 2»/);
  assert.doesNotMatch(t, /Mercaboot\s+(2|3|v\d)/i);
});

test('el APK se llama Mercaboot.apk y su Release se titula «Mercaboot»', () => {
  const w = leer('.github/workflows/build-apk.yml');
  assert.match(w, /--title "Mercaboot"/);
  assert.match(w, /gh release create sin-voz-apk Mercaboot\.apk/);
  assert.doesNotMatch(w, /Mercaboot-sin-voz/);
  assert.doesNotMatch(w, /--title "[^"]*(versi[oó]n|sin voz|\b[0-9]\b)/i);
  assert.doesNotMatch(w, /Mercaboot 2/);
});

test('el nombre de la app no lleva versión en ningún lugar de la app', () => {
  const textos = ['src/app/acerca-de.tsx', 'src/app/ayuda.tsx', 'src/app/index.tsx', 'app.json'].map(leer).join('\n');
  assert.doesNotMatch(textos, /Mercaboot\s+(2|3)\b/);
  assert.doesNotMatch(textos, /Mercado\s?Bot/i);
});
