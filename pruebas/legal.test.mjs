// Las páginas legales (política de privacidad y «eliminar mi cuenta») que Google Play exige.
// Revisa que se llenen bien, que no quede nada a medias y que lo que dicen coincida con lo que hace la app.
// Autor: José David Pérez Miguel
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { fechaEnEspanol, correoValido, llenar, paginas } = require('../scripts/preparar-paginas-legales.cjs');
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const origen = path.join(raiz, 'docs', 'play', 'web');
const leer = (f) => fs.readFileSync(path.join(origen, f), 'utf8');
const DATOS = { correo: 'contacto@ejemplo.com', fecha: '30 de noviembre de 2026' };

test('la fecha sale en español', () => {
  assert.equal(fechaEnEspanol(new Date(2026, 10, 30)), '30 de noviembre de 2026');
  assert.equal(fechaEnEspanol(new Date(2027, 0, 5)), '5 de enero de 2027');
});

test('el correo se valida sin dejar pasar errores de dedo', () => {
  assert.ok(correoValido('david@ejemplo.com'));
  assert.ok(correoValido('david.perez+mercaboot@correo.mx'));
  for (const mal of ['', 'david', 'david@', '@ejemplo.com', 'david@ejemplo', 'da vid@ejemplo.com', 'a@b@c.com', undefined, null, 'x'.repeat(130) + '@a.com']) {
    assert.equal(correoValido(mal), false, `«${mal}» no debería valer`);
  }
});

test('llenar() cambia las marcas y se niega a dejar alguna sin llenar', () => {
  assert.equal(llenar('a {{CORREO}} b {{FECHA}} c {{CORREO}}', DATOS), 'a contacto@ejemplo.com b 30 de noviembre de 2026 c contacto@ejemplo.com');
  assert.throws(() => llenar('hola {{OTRA}}', DATOS), /sin llenar/);
  assert.throws(() => llenar('hola', { correo: 'mal', fecha: 'x' }), /correo/);
});

test('hay tres páginas y todas se llenan completas, sin marcas sobrantes', () => {
  const lista = paginas(origen);
  assert.deepEqual(lista, ['eliminar-cuenta.html', 'index.html', 'privacidad.html']);
  for (const f of lista) {
    const lleno = llenar(leer(f), DATOS);
    assert.ok(!lleno.includes('{{'), `${f} todavía tiene marcas`);
    assert.ok(lleno.includes(DATOS.correo), `${f} no muestra el correo de contacto`);
  }
});

test('cada página es un documento completo, en español y pensado para el celular', () => {
  for (const f of paginas(origen)) {
    const h = leer(f);
    assert.match(h, /^<!doctype html>/i, f);
    assert.match(h, /<html lang="es">/, f);
    assert.match(h, /<meta name="viewport" content="width=device-width, initial-scale=1">/, f);
    assert.match(h, /<title>[^<]*Mercaboot[^<]*<\/title>/, f);
    // Sin recursos de afuera: ni letras, ni scripts, ni rastreadores. Una página de privacidad no debe espiar a nadie.
    assert.ok(!/<script/i.test(h), `${f} no debe llevar scripts`);
    assert.ok(!/\ssrc\s*=/i.test(h), `${f} no debe cargar nada de afuera (src=)`);
    assert.ok(!/<link[^>]+stylesheet/i.test(h), `${f} no debe cargar hojas de estilo de afuera`);
    assert.ok(!/<img/i.test(h), `${f} no debe cargar imágenes de afuera`);
    assert.ok(!/url\(\s*['"]?https?:/i.test(h), `${f} no debe cargar letras o imágenes de afuera desde el CSS`);
  }
});

test('los enlaces de una página a otra existen', () => {
  const nombres = new Set(paginas(origen));
  for (const f of nombres) {
    for (const m of leer(f).matchAll(/href="([^"#:]+\.html)(?:#[^"]*)?"/g)) {
      assert.ok(nombres.has(m[1]), `${f} apunta a ${m[1]}, que no existe`);
    }
  }
});

test('la página de eliminar cuenta cumple lo que Google pide', () => {
  const h = leer('eliminar-cuenta.html');
  // Nombre de la app y del desarrollador tal como aparecen en la tienda
  assert.ok(h.includes('Mercaboot'));
  assert.ok(h.includes('José David Pérez Miguel'));
  // Camino con la app y camino sin la app (sin reinstalar nada)
  assert.match(h, /«Eliminar mi cuenta»/);
  assert.match(h, /ELIMINAR/);
  assert.match(h, /mailto:\{\{CORREO\}\}\?subject=/);
  assert.match(h, /Sin la app/i);
  // Qué se borra, qué se queda y cuánto tarda
  assert.match(h, /Se borra para siempre/);
  assert.match(h, /sin tu nombre ni tu cuenta/i);
  assert.match(h, /20 días hábiles/);
  // Lo mismo que dice la pantalla de la app (src/lib/eliminarCuenta.ts)
  for (const frase of ['reporte', 'registro de seguridad', 'códigos de barras', 'pedidos en curso']) {
    assert.ok(h.toLowerCase().includes(frase), `falta hablar de: ${frase}`);
  }
});

test('la política de privacidad dice lo que de verdad hace la app', () => {
  const h = leer('privacidad.html');
  for (const frase of [
    'José David Pérez Miguel',
    'Supabase',
    'Anthropic',
    'Open Food Facts',
    'Firebase Cloud Messaging',
    'No vendemos',
    'no mostramos anuncios',
    'Reportar esta receta',
    'eliminar-cuenta.html',
    '18 años',
  ]) {
    assert.ok(h.toLowerCase().includes(frase.toLowerCase()), `la política no menciona: ${frase}`);
  }
  // La ubicación del cliente nunca se guarda; la del negocio sí (y la política lo dice claro)
  assert.match(h, /No se envía ni se guarda/);
  assert.match(h, /Usar mi ubicación actual/);
});

test('el código de la app usa las mismas palabras que la política', () => {
  // La app y la página tienen que decir lo mismo: si cambia lo que la app borra o guarda, esta prueba avisa.
  const cuenta = fs.readFileSync(path.join(raiz, 'src', 'lib', 'eliminarCuenta.ts'), 'utf8');
  assert.match(cuenta, /PALABRA_DE_CONFIRMACION = 'ELIMINAR'/);
  assert.match(cuenta, /Los códigos de barras que ayudaste a juntar/);
});

test('las direcciones de las páginas legales coinciden en la app y en las guías para Google Play', () => {
  const config = fs.readFileSync(path.join(raiz, 'src', 'config.ts'), 'utf8');
  const base = /export const URL_LEGAL = '([^']+)'/.exec(config)?.[1];
  assert.ok(base && base.startsWith('https://'), 'falta URL_LEGAL en src/config.ts');
  const privacidad = `${base}/privacidad.html`;
  const eliminar = `${base}/eliminar-cuenta.html`;
  // Las guías le dicen a David qué dirección pegar en Play Console: tiene que ser la misma que abre la app.
  const guia = (f) => fs.readFileSync(path.join(raiz, 'docs', 'play', f), 'utf8');
  assert.ok(guia('DECLARACIONES.md').includes(privacidad), 'DECLARACIONES.md tiene otra dirección de privacidad');
  assert.ok(guia('DECLARACIONES.md').includes(eliminar), 'DECLARACIONES.md tiene otra dirección para eliminar la cuenta');
  assert.ok(guia('SEGURIDAD-DE-DATOS.md').includes(eliminar), 'SEGURIDAD-DE-DATOS.md tiene otra dirección para eliminar la cuenta');
  // Y la app tiene que ofrecer los enlaces (Google pide la política de privacidad también dentro de la app)
  const acerca = fs.readFileSync(path.join(raiz, 'src', 'app', 'acerca-de.tsx'), 'utf8');
  assert.match(acerca, /abrir\(URL_PRIVACIDAD\)/);
  assert.match(acerca, /abrir\(URL_ELIMINAR_CUENTA\)/);
  const registro = fs.readFileSync(path.join(raiz, 'src', 'app', 'registro.tsx'), 'utf8');
  assert.match(registro, /Linking\.openURL\(URL_PRIVACIDAD\)/);
});

test('la ficha de la tienda respeta los límites de Google Play', () => {
  const ficha = (f) => fs.readFileSync(path.join(raiz, 'docs', 'play', 'ficha', f), 'utf8');
  assert.ok(ficha('titulo.txt').length <= 30, 'el título pasa de 30 caracteres');
  assert.ok(ficha('descripcion-corta.txt').length <= 80, 'la descripción corta pasa de 80 caracteres');
  assert.ok(ficha('descripcion-completa.txt').length <= 4000, 'la descripción completa pasa de 4000 caracteres');
  assert.ok(ficha('novedades.txt').length <= 500, 'las novedades pasan de 500 caracteres');
  // Google rechaza fichas que prometen de más o presumen: nada de «el mejor», «número 1», precios ni llamados a descargar con estrellas.
  const todo = ['titulo.txt', 'descripcion-corta.txt', 'descripcion-completa.txt', 'novedades.txt'].map(ficha).join('\n');
  assert.ok(!/\b(el mejor|la mejor|número 1|no\.? ?1|#1|gratis para siempre|descarga ya|★|⭐)/i.test(todo), 'la ficha tiene frases que Google puede rechazar');
});

test('al crear la cuenta se aceptan las reglas de la comunidad, y la app y MODERACION.md las dicen igual', () => {
  // Google Play (contenido que escribe la gente): hay que aceptar las reglas antes de publicar algo, y las reglas tienen que definir lo prohibido.
  const leerApp = (...partes) => fs.readFileSync(path.join(raiz, 'src', ...partes), 'utf8');
  const registro = leerApp('app', 'registro.tsx');
  assert.match(registro, /Al crearla aceptas la/);
  assert.match(registro, /reglas de la comunidad/);
  assert.match(registro, /router\.push\('\/acerca-de'\)/);
  // «Acerca de» se abre desde el registro, o sea sin haber iniciado sesión
  assert.match(leerApp('app', '_layout.tsx'), /PANTALLAS_PUBLICAS = new Set\(\[[^\]]*'acerca-de'/);

  const acerca = leerApp('app', 'acerca-de.tsx').replace(/\s+/g, ' ');
  const moderacion = fs.readFileSync(path.join(raiz, 'docs', 'MODERACION.md'), 'utf8');
  // Cada regla del documento tiene su par en la pantalla (la primera frase es la de la app; la segunda, la del documento)
  const reglas = [
    ['No insultes, amenaces, acoses ni discrimines', 'Insultar, amenazar, acosar o discriminar'],
    ['propaganda ni de mensajes repetidos', 'Mandar propaganda o mensajes repetidos'],
    ['te hagas pasar por otra persona', 'hacerse pasar por otra persona'],
    ['contenido sexual, violento o ilegal', 'Publicar contenido sexual, violento o ilegal'],
    ['reseñas falsas', 'Escribir reseñas falsas'],
    ['su cuenta suspendida', 'su cuenta suspendida'],
  ];
  for (const [enLaApp, enElDocumento] of reglas) {
    assert.ok(acerca.includes(enLaApp), `«Acerca de» no dice: ${enLaApp}`);
    assert.ok(moderacion.includes(enElDocumento), `MODERACION.md no dice: ${enElDocumento}`);
  }
  assert.ok(acerca.includes('reportar o bloquear'), '«Acerca de» tiene que decir cómo reportar y bloquear');
});
