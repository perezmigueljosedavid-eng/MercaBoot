/**
 * Pruebas de la pantalla «Créditos» (src/app/creditos.tsx y src/lib/creditos.ts): que los nombres y los cargos sean los mismos que
 * en «Acerca de» y en la licencia, que las fotos y pegatinas existan y midan lo que dicen, que la cinta siempre vaya pegada a una
 * tarjeta (nunca suelta), que la pantalla se pueda abrir sin cuenta y desde los tres lugares donde se enlaza, y que la animación
 * respete «reducir movimiento». Se corren con:  npm test.
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';

register('./ayuda/extension-ts.mjs', import.meta.url);
const D = await import('../src/lib/creditos.ts');

const leer = (ruta) => readFileSync(new URL('../' + ruta, import.meta.url), 'utf8');
const bytes = (ruta) => readFileSync(new URL('../' + ruta, import.meta.url));

/** Medidas de un PNG (cabecera IHDR) o de un WebP (VP8 / VP8L / VP8X). */
function medidas(ruta) {
  const b = bytes(ruta);
  if (b.subarray(1, 4).toString() === 'PNG') return { ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20) };
  assert.equal(b.subarray(0, 4).toString(), 'RIFF');
  assert.equal(b.subarray(8, 12).toString(), 'WEBP');
  const tipo = b.subarray(12, 16).toString();
  if (tipo === 'VP8X') return { ancho: 1 + b.readUIntLE(24, 3), alto: 1 + b.readUIntLE(27, 3) };
  if (tipo === 'VP8L') {
    const v = b.readUInt32LE(21);
    return { ancho: (v & 0x3fff) + 1, alto: ((v >> 14) & 0x3fff) + 1 };
  }
  assert.equal(tipo, 'VP8 ');
  return { ancho: b.readUInt16LE(26) & 0x3fff, alto: b.readUInt16LE(28) & 0x3fff };
}

test('los nombres y los cargos son los mismos que en «Acerca de» y en la licencia', () => {
  const acerca = leer('src/app/acerca-de.tsx');
  const licencia = leer('LICENSE');
  for (const p of D.PERSONAS) {
    assert.ok(acerca.includes(p.nombre), `«Acerca de» no dice «${p.nombre}»`);
    assert.ok(acerca.includes(`${p.rol}:`), `«Acerca de» no dice «${p.rol}»`);
    assert.ok(licencia.includes(`${p.rol}: ${p.nombre}`), `la licencia no dice «${p.rol}: ${p.nombre}»`);
  }
  assert.deepEqual(D.PERSONAS.map((p) => p.id), ['david', 'izebel']);
  assert.match(D.DERECHOS, /José David Pérez Miguel/);
});

test('las fotos y las pegatinas existen y miden lo que dice la tabla', () => {
  for (const [clave, p] of Object.entries(D.PEGATINAS)) {
    const m = medidas(`assets/creditos/${p.archivo}`);
    assert.deepEqual(m, { ancho: p.ancho, alto: p.alto }, `${clave} (${p.archivo}) cambió de medidas`);
  }
  for (const p of D.PERSONAS) {
    const m = medidas(`assets/creditos/${p.foto}`);
    assert.deepEqual(m, { ancho: p.fotoAncho, alto: p.fotoAlto }, `${p.foto} cambió de medidas`);
  }
});

test('la pantalla carga todas las imágenes de la tabla y no queda ninguna sin usar ni ninguna que no exista', () => {
  const pantalla = leer('src/app/creditos.tsx');
  const pedidas = [...pantalla.matchAll(/require\('\.\.\/\.\.\/assets\/creditos\/([^']+)'\)/g)].map((m) => m[1]).sort();
  const tabla = [...Object.values(D.PEGATINAS).map((p) => p.archivo), ...D.PERSONAS.map((p) => p.foto)].sort();
  assert.deepEqual(pedidas, tabla);
});

test('«limpia»: poquito de todo (a lo mucho dos pegatinas sobre cada foto, sin repetir)', () => {
  for (const p of D.PERSONAS) assert.ok(p.pegatinas.length <= 2, `${p.id} tiene demasiadas pegatinas`);
  const usadas = D.PERSONAS.flatMap((p) => p.pegatinas.map((x) => x.clave));
  assert.equal(new Set(usadas).size, usadas.length, 'una pegatina repetida');
  const pantalla = leer('src/app/creditos.tsx');
  // los textos largos de la primera versión ya no están
  for (const viejo of ['AGRADECIMIENTOS', 'ORIGEN', 'La gente y las piezas detrás de Mercaboot', 'Cartelito']) {
    assert.ok(!pantalla.includes(viejo), `sobra «${viejo}»`);
  }
});

test('ya no hay cinta de cuadros (ni suelta ni en la orilla de las tarjetas)', () => {
  assert.ok(!('cintaAzul' in D.PEGATINAS));
  assert.ok(!existsSync(new URL('../assets/creditos/cinta-azul.png', import.meta.url)));
  for (const p of D.PERSONAS) assert.ok(!('cinta' in p), `${p.id} todavía tiene cinta`);
  const pantalla = leer('src/app/creditos.tsx');
  assert.ok(!/cinta/i.test(pantalla), 'la pantalla todavía habla de la cinta');
  assert.ok(!/cinta/i.test(leer('src/lib/creditos.ts').replace(/sin cinta/gi, '')));
});

test('los colores son los de la app (nada de colores sueltos fuera de la paleta)', () => {
  const pantalla = leer('src/app/creditos.tsx');
  const sueltos = [...pantalla.matchAll(/['"`](#[0-9a-fA-F]{3,8})['"`]/g)].map((m) => m[1]);
  const paleta = leer('src/ui/theme.ts').toLowerCase();
  for (const c of sueltos) {
    assert.ok(paleta.includes(c.toLowerCase()) || ['#fff', '#ffffff', '#000', '#000000'].includes(c.toLowerCase()), `color ${c} fuera de la paleta`);
  }
  assert.match(pantalla, /C\.green/);
  assert.match(pantalla, /C\.amber/);
});

test('se puede abrir sin cuenta y se llega desde los dos perfiles y desde «Acerca de»', () => {
  assert.match(leer('src/app/_layout.tsx'), /PANTALLAS_PUBLICAS = new Set\(\[[^\]]*'creditos'/);
  for (const ruta of ['src/app/cliente/perfil.tsx', 'src/app/comerciante/perfil.tsx']) {
    assert.match(leer(ruta), /texto="Créditos" onPress=\{\(\) => router\.push\('\/creditos'\)\}/, `${ruta} no enlaza a Créditos`);
  }
  assert.match(leer('src/app/acerca-de.tsx'), /router\.push\('\/creditos'\)/);
});

test('respeta «reducir movimiento»: todo queda quieto y ya puesto, y el confeti ni se dibuja', () => {
  const pantalla = leer('src/app/creditos.tsx');
  assert.match(pantalla, /AccessibilityInfo\.isReduceMotionEnabled\(\)/);
  assert.match(pantalla, /reduceMotionChanged/);
  assert.match(pantalla, /if \(sinMov\) return null;/);
  // cada animación que se repite se detiene cuando la persona lo pidió
  assert.ok((pantalla.match(/sinMov/g) ?? []).length >= 20);
});

test('las fotos tienen descripción para lectores de pantalla y el título es un encabezado', () => {
  for (const p of D.PERSONAS) assert.match(p.descripcionFoto, new RegExp(p.nombre));
  const pantalla = leer('src/app/creditos.tsx');
  assert.match(pantalla, /accessibilityLabel=\{persona\.descripcionFoto\}/);
  assert.match(pantalla, /accessibilityRole="header"/);
});

test('el nombre sale tal cual (sin «&quot;» ni entidades a la vista)', () => {
  const pantalla = leer('src/app/creditos.tsx');
  assert.ok(!/&quot;|&amp;|&#39;/.test(pantalla));
  for (const p of D.PERSONAS) assert.ok(!/&\w+;|&#\d+;/.test(p.nombre));
});

test('dice de dónde son los autores: licenciatura en Computación, Facultad de Ciencias, UABJO', () => {
  assert.equal(D.ESCUELA.carrera, 'Licenciatura en Computación');
  assert.equal(D.ESCUELA.facultad, 'Facultad de Ciencias');
  assert.equal(D.ESCUELA.universidad, 'Universidad Autónoma Benito Juárez de Oaxaca');
  const pantalla = leer('src/app/creditos.tsx');
  assert.match(pantalla, /ESCUELA\.carrera/);
  assert.match(pantalla, /ESCUELA\.facultad/);
  assert.match(pantalla, /ESCUELA\.universidad/);
});
