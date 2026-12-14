/**
 * Pruebas del cartel de «Comparte tu negocio» (src/lib/cartel.ts): el dibujo que se imprime, sus dos versiones (a color y en blanco
 * y negro), que lo que escribió el comerciante no pueda meter código, que el nombre siempre quepa y que en el cartel salga solo lo
 * que le sirve al cliente (nada de botones, explicaciones ni la dirección larga). Se corren con:  npm test.
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';

register('./ayuda/extension-ts.mjs', import.meta.url);
const K = await import('../src/lib/cartel.ts');
const E = await import('../src/lib/enlaces.ts');

const leer = (ruta) => readFileSync(new URL('../' + ruta, import.meta.url), 'utf8');
const ID = 'ccf860f4-03cc-45bf-b2a6-686afb0ba8a3';
const negocio = { id: ID, nombre: 'Abarrotes "David"', giro: 'Abarrotes' };

/** Todos los textos que se dibujan en el cartel (lo que ve quien lo lee). */
const textosDe = (svg) => [...svg.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
const sinEntidades = (t) => t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

test('el cartel es una hoja carta (612 × 792) en un solo SVG bien armado', () => {
  for (const modo of ['color', 'bn']) {
    const svg = K.cartelSvg(negocio, modo);
    assert.match(svg, /^<svg [^>]*viewBox="0 0 612 792"/);
    assert.equal((svg.match(/<svg\b/g) ?? []).length, 1);
    assert.ok(svg.trimEnd().endsWith('</svg>'));
    // las etiquetas que se abren se cierran (las que no son de una sola pieza)
    for (const etiqueta of ['g', 'text', 'defs', 'clipPath']) {
      assert.equal((svg.match(new RegExp(`<${etiqueta}[\\s>]`, 'g')) ?? []).length, (svg.match(new RegExp(`</${etiqueta}>`, 'g')) ?? []).length, `<${etiqueta}> sin cerrar`);
    }
    assert.ok(!/<script|javascript:|onload=|onerror=/i.test(svg));
  }
  assert.equal(K.ANCHO_CARTEL, 612);
  assert.equal(K.ALTO_CARTEL, 792);
});

test('lleva el nombre, el giro, a Boti y los tres pasos; y NADA administrativo', () => {
  const textos = textosDe(K.cartelSvg(negocio)).map(sinEntidades);
  for (const esperado of ['Abarrotes "David"', 'Abarrotes', 'MERCABOOT', 'Mira lo que hay hoy', '¡Escanéame!', 'Apunta la cámara aquí', 'Abre la cámara', 'Apunta al código', '¡Listo!']) {
    assert.ok(textos.includes(esperado), `falta «${esperado}»`);
  }
  const svg = K.cartelSvg(negocio);
  assert.ok(svg.includes('cartel-boti-recorte'), 'falta Boti');
  // lo de la pantalla del comerciante no va impreso
  const todo = textos.join(' ');
  for (const prohibido of ['Compartir', 'WhatsApp', 'Copiar enlace', 'Imprimir', 'PDF', 'escaparate', 'imprenta', '¿Cómo lo ven', 'http', 'github', ID]) {
    assert.ok(!todo.includes(prohibido), `no debería salir «${prohibido}» en el cartel`);
  }
  assert.ok(!svg.includes('github.io'), 'la dirección larga no se escribe en el cartel (solo va dentro del QR)');
});

test('un negocio sin giro no deja una pastilla vacía', () => {
  const textos = textosDe(K.cartelSvg({ id: ID, nombre: 'Tortillería La Güera' })).map(sinEntidades);
  assert.ok(textos.includes('Tortillería La Güera'));
  assert.ok(!textos.includes(''));
});

test('lo que escribió el comerciante se escapa: no puede meter código en el cartel', () => {
  const malo = { id: ID, nombre: '</text><script>alert(1)</script><b onload="x">Tienda & Cía</b>', giro: '"><img src=x onerror=alert(2)>' };
  for (const modo of ['color', 'bn']) {
    const svg = K.cartelSvg(malo, modo);
    assert.ok(!/<script|<img|<b\b/i.test(svg), 'se coló una etiqueta');
    assert.ok(!/<\/text><script/.test(svg));
    const html = K.cartelHtml(malo, modo);
    assert.ok(!/<script|<img|<b\b/i.test(html));
    assert.equal((html.match(/<title>/g) ?? []).length, 1);
  }
});

test('el nombre siempre cabe: se parte en renglones parejos y se achica solo si hace falta', () => {
  const ANCHO = 500;
  const casos = [
    'Tienda',
    'Abarrotes "David"',
    'Tortillería La Güera',
    'Frutería y Verdulería Doña María de la Santa Cruz Xoxocotlán',
    'Supercalifragilisticoespialidosoextraordinariamente grande',
    'A'.repeat(80),
    'W'.repeat(30) + ' ' + 'M'.repeat(30),
    '🍎🍋🥑 Frutas del día 🍎🍋🥑',
    '   ',
  ];
  for (const nombre of casos) {
    const { lineas, tam } = K.ajustarNombre(nombre, ANCHO);
    assert.ok(lineas.length >= 1 && lineas.length <= 3, `«${nombre}»: ${lineas.length} renglones`);
    assert.ok(tam >= 14 && tam <= 56, `«${nombre}»: tamaño ${tam}`);
    for (const l of lineas) assert.ok(K.anchoDeTexto(l, tam) <= ANCHO + 0.5, `«${nombre}»: «${l}» mide ${K.anchoDeTexto(l, tam).toFixed(0)} y no cabe en ${ANCHO}`);
  }
  // un nombre corto va en un renglón y grande; uno largo se parte y se achica
  assert.deepEqual(K.ajustarNombre('Tienda', ANCHO), { lineas: ['Tienda'], tam: 56 });
  const largo = K.ajustarNombre('Frutería y Verdulería Doña María de la Santa Cruz Xoxocotlán', ANCHO);
  assert.equal(largo.lineas.length, 3);
  assert.ok(largo.tam < 40);
  // los renglones salen parejos: ninguno es mucho más corto que otro
  const anchos = largo.lineas.map((l) => K.anchoDeTexto(l, largo.tam));
  assert.ok(Math.min(...anchos) > Math.max(...anchos) * 0.6, 'renglones muy desiguales');
  // sin nombre: «Mi negocio»
  assert.equal(K.ajustarNombre('   ', ANCHO).lineas.join(' '), 'Mi negocio');
});

test('el giro largo se recorta con «…» y no se sale de su pastilla', () => {
  assert.equal(K.recortarLinea('Abarrotes', 360, 17), 'Abarrotes');
  const r = K.recortarLinea('Frutas y verduras, abarrotes y mucho más para toda la familia', 360, 17);
  assert.ok(r.endsWith('…') && K.anchoDeTexto(r, 17) <= 360);
  const svg = K.cartelSvg({ id: ID, nombre: 'Tienda', giro: 'Frutas y verduras, abarrotes y mucho más para toda la familia' });
  assert.ok(textosDe(svg).some((t) => t.endsWith('…')));
});

test('la versión en blanco y negro solo usa negro, blanco y grises', () => {
  const svg = K.cartelSvg({ id: ID, nombre: 'Frutería y Verdulería Doña María', giro: 'Fruta' }, 'bn');
  const colores = [...svg.matchAll(/#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})\b/g)].map((m) => m[1].toUpperCase());
  assert.ok(colores.length > 10);
  for (const c of colores) {
    const hex = c.length === 3 ? c.split('').map((x) => x + x).join('') : c;
    assert.ok(hex.slice(0, 2) === hex.slice(2, 4) && hex.slice(2, 4) === hex.slice(4, 6), `#${c} no es gris`);
  }
  assert.ok(!/rgb\(|hsl\(/i.test(svg));
  // y la de color sí trae el verde y el amarillo de Mercaboot
  const color = K.cartelSvg(negocio, 'color');
  assert.ok(color.includes('#1F7A4D') && color.includes('#F2B33D'));
  assert.deepEqual(K.MODOS_CARTEL.map((m) => m.id), ['color', 'bn']);
});

test('el QR del cartel es el enlace del negocio y se lee sin problemas', async () => {
  const { crearQR, trazoSvg } = await import('../src/lib/qr.ts');
  const esperado = trazoSvg(crearQR(E.enlaceDeNegocio(ID), 'M'), 4).d;
  for (const modo of ['color', 'bn']) assert.ok(K.cartelSvg(negocio, modo).includes(`d="${esperado}"`), `el QR de la versión ${modo} no es el del negocio`);
  // negro puro sobre blanco puro, para que cualquier cámara lo lea
  const svg = K.cartelSvg(negocio, 'color');
  assert.match(svg, /<rect width="\d+" height="\d+" fill="#FFFFFF"\/>\s*<path d="[^"]+" fill="#000000"\/>/);
  // con 4 módulos de margen blanco alrededor (lo pide el estándar)
  assert.equal(trazoSvg(crearQR(E.enlaceDeNegocio(ID), 'M'), 4).lado, crearQR(E.enlaceDeNegocio(ID), 'M').tamano + 8);
});

test('con un nombre muy largo, el QR se achica pero nunca se sale de la hoja ni pasa de 190 de lado', () => {
  for (const nombre of ['Tienda', 'Abarrotes "David"', 'Frutería y Verdulería Doña María de la Santa Cruz Xoxocotlán', 'X'.repeat(200)]) {
    const svg = K.cartelSvg({ id: ID, nombre, giro: 'Frutas y verduras, abarrotes y mucho más para toda la familia' });
    const tarjeta = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="20" fill="#FFFFFF" stroke="#1F7A4D" stroke-width="5"\/>/g)][0];
    assert.ok(tarjeta, 'no se encontró la tarjeta del QR');
    const [x, y, w, h] = tarjeta.slice(1).map(Number);
    assert.ok(w >= 190 && w <= 246 && w === h, `QR de ${w}`);
    assert.ok(x + w <= 612 - 40 && y + h < 700, 'el QR se sale de su lugar');
    // los pasos y el pie caben dentro de la hoja
    const ys = [...svg.matchAll(/<text\b[^>]* y="([\d.]+)"/g)].map((m) => Number(m[1]));
    assert.ok(Math.max(...ys) < 764, `un texto queda en y=${Math.max(...ys)}, fuera del marco`);
  }
});

test('el HTML para imprimir: una sola hoja carta, sin márgenes (sin fecha ni dirección del navegador) y con colores exactos', () => {
  for (const modo of ['color', 'bn']) {
    const html = K.cartelHtml(negocio, modo);
    assert.ok(html.startsWith('<!doctype html>'));
    assert.match(html, /@page\s*{\s*size:\s*letter;\s*margin:\s*0;?\s*}/);
    assert.match(html, /print-color-adjust:\s*exact/);
    assert.match(html, /overflow:\s*hidden/);
    assert.equal((html.match(/<svg\b/g) ?? []).length, 1);
    assert.ok(html.includes(K.cartelSvg(negocio, modo, { paraPantalla: true })), 'el HTML debe llevar el mismo cartel que la vista previa');
  }
  // la vista previa de la pantalla no lleva título ni etiquetas de accesibilidad (las pone su contenedor); el cartel suelto sí
  const pantalla = K.cartelSvg(negocio, 'color', { paraPantalla: true });
  assert.ok(!pantalla.includes('<title>') && !pantalla.includes('aria-label'));
  assert.ok(K.cartelSvg(negocio, 'color').includes('<title>Cartel de'));
});

test('la pantalla y la impresión están conectadas', () => {
  const pantalla = leer('src/app/compartir-negocio.tsx');
  const compartir = leer('src/lib/compartir.ts');
  const web = leer('src/lib/imprimirWeb.ts');
  // la pantalla deja elegir color o blanco y negro, muestra el cartel y lo manda a imprimir con esa elección
  assert.ok(pantalla.includes('MODOS_CARTEL') && pantalla.includes('<CartelVista'));
  assert.ok(/imprimirCartel\(datos, modo\)/.test(pantalla) && /compartirCartelPdf\(datos, modo\)/.test(pantalla));
  // y ya no pone sus textos explicativos dentro de lo que se imprime
  assert.ok(!pantalla.includes('cartelHtml'), 'la pantalla no arma el cartel: lo hace lib/cartel.ts');
  // en la web NO se usa expo-print (imprimiría la pantalla entera con sus botones): se imprime una página aparte
  assert.ok(/Platform\.OS === 'web'\) return imprimirHtmlEnWeb\(cartelHtml\(n, modo\)\)/.test(compartir));
  assert.equal((compartir.match(/imprimirHtmlEnWeb\(/g) ?? []).length, 2, 'imprimir y PDF usan la impresión web');
  assert.ok(web.includes('iframe') && web.includes('.print()') && web.includes('window.open'));
  assert.ok(!/from 'expo-print'/.test(web));
  // el cartel viejo ya no existe en enlaces.ts
  assert.ok(!leer('src/lib/enlaces.ts').includes('cartelHtml'));
});

test('en la vista previa de la pantalla el nombre sale como lo escribió el comerciante (sin «&quot;» ni «&amp;» a la vista)', () => {
  // SvgXml (react-native-svg) no decodifica entidades: las dibujaría tal cual. Por eso la pantalla pide el texto en crudo.
  const nombres = ['Abarrotes "David"', 'Tacos & Más', "Doña Mary's", 'Frutería "La Güera" & Hijos'];
  for (const nombre of nombres) {
    for (const modo of ['color', 'bn']) {
      const svg = K.cartelSvg({ id: ID, nombre, giro: 'Abarrotes y miscelánea' }, modo, { paraPantalla: true, sinEntidades: true });
      const textos = textosDe(svg);
      assert.ok(!textos.some((t) => /&(quot|amp|lt|gt|#39);/.test(t)), `se ve una entidad en ${JSON.stringify(nombre)}: ${textos.join(' | ')}`);
      assert.ok(textos.join(' ').replace(/\s+/g, ' ').includes(nombre.replace(/\s+/g, ' ').split(' ')[0]), 'falta el nombre');
      // el nombre completo está en el dibujo, partido en renglones si hace falta
      const dibujado = textos.slice(1).join(' ').replace(/\s+/g, ' ');
      assert.ok(dibujado.includes(nombre), `el nombre no sale completo: ${dibujado}`);
    }
  }
  // sin entidades NO significa sin protección: nadie puede meter etiquetas
  const malo = { id: ID, nombre: '</text><script>alert(1)</script><b>Tienda</b>', giro: '"><img src=x onerror=alert(2)>' };
  for (const modo of ['color', 'bn']) {
    const svg = K.cartelSvg(malo, modo, { paraPantalla: true, sinEntidades: true });
    assert.ok(!/<script|<img|<b\b/i.test(svg), 'se coló una etiqueta en la vista previa');
    assert.equal((svg.match(/<svg\b/g) ?? []).length, 1);
  }
  // el HTML que se imprime SÍ lleva entidades (el navegador las decodifica) y la vista previa de la app pide el texto en crudo
  assert.ok(K.cartelHtml(negocio, 'color').includes('&quot;David&quot;'));
  assert.match(leer('src/ui/CartelVista.tsx'), /sinEntidades:\s*true/);
});
