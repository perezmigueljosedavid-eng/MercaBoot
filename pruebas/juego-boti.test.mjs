/**
 * Pruebas del minijuego «Boti al vuelo» (src/lib/juegoBoti.ts) y de lo que se guarda: récord, rangos y estadísticas.
 * Se corren con:  npm test   (Node 22.18 o más nuevo).
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';

register('./ayuda/extension-ts.mjs', import.meta.url);
const J = await import('../src/lib/juegoBoti.ts');

const leer = (r) => readFileSync(new URL('../' + r, import.meta.url), 'utf8');
const ALTO = 190;

/** Un jugador de prueba: va hacia lo bueno que está por caer y esquiva nubes. `vel` = unidades por segundo que puede moverse. */
function jugar({ semilla, vel, maxSeg = 400, esquiva = true }) {
  const p = J.crearPartida({ alto: ALTO, semilla });
  const linea = J.lineaDe(p.alto);
  const eventos = [];
  const dt = 1 / 60;
  let t = 0;
  while (!p.terminada && t < maxSeg) {
    const bueno = p.cosas.filter((c) => !c.perdida && c.y < linea && c.tipo !== 'nube').sort((a, b) => (linea - a.y) / a.vy - (linea - b.y) / b.vy)[0];
    if (bueno) J.moverA(p, bueno.x);
    if (esquiva) {
      const nube = p.cosas.find((c) => c.tipo === 'nube' && !c.perdida && c.y < linea && Math.abs(c.x - p.x) < 16 && (linea - c.y) / c.vy < 0.5);
      if (nube) J.moverA(p, p.x + (nube.x < p.x ? 18 : -18));
    }
    const antes = p.x;
    eventos.push(...J.avanzar(p, dt));
    if (Math.abs(p.x - antes) > vel * dt) p.x = antes + Math.sign(p.x - antes) * vel * dt;
    t += dt;
  }
  return { p, eventos, t };
}

test('con la misma semilla la partida es idéntica; con otra, distinta', () => {
  const a = jugar({ semilla: 7, vel: 90, maxSeg: 40 });
  const b = jugar({ semilla: 7, vel: 90, maxSeg: 40 });
  const c = jugar({ semilla: 8, vel: 90, maxSeg: 40 });
  assert.equal(a.p.puntos, b.p.puntos);
  assert.deepEqual(a.p.cosas.map((x) => [x.tipo, x.x.toFixed(3)]), b.p.cosas.map((x) => [x.tipo, x.x.toFixed(3)]));
  assert.notDeepEqual(a.p.cosas.map((x) => x.x.toFixed(3)), c.p.cosas.map((x) => x.x.toFixed(3)));
});

test('al empezar: 3 vidas, 0 puntos, Boti al centro, y las primeras tres cosas siempre son ricas', () => {
  const p = J.crearPartida({ alto: ALTO });
  assert.equal(p.vidas, 3);
  assert.equal(p.puntos, 0);
  assert.equal(p.x, 50);
  for (let s = 1; s <= 25; s++) {
    const q = J.crearPartida({ alto: ALTO, semilla: s });
    const tipos = [];
    while (tipos.length < 3) {
      J.avanzar(q, 0.05);
      for (const c of q.cosas) if (!tipos.some((t) => t.id === c.id)) tipos.push(c);
    }
    assert.ok(tipos.slice(0, 3).every((c) => J.BUENAS.includes(c.tipo)), `semilla ${s}: ${tipos.map((c) => c.tipo)}`);
  }
});

test('Boti se mueve suave hacia donde lo mandan y nunca se sale de la pantalla', () => {
  const p = J.crearPartida({ alto: ALTO });
  J.moverA(p, -50);
  assert.equal(p.objetivo, J.BOTI_W / 2);
  J.moverA(p, 500);
  assert.equal(p.objetivo, J.MUNDO_ANCHO - J.BOTI_W / 2);
  J.moverA(p, 80);
  const x0 = p.x;
  J.avanzar(p, 0.016);
  assert.ok(p.x > x0 && p.x < 80, 'avanza un poco, no salta');
  for (let i = 0; i < 120; i++) J.avanzar(p, 0.016);
  assert.ok(Math.abs(p.x - 80) < 1, 'llega');
});

/** Pone una cosa justo antes de la línea de atrapar. */
function poner(p, tipo, x) {
  const linea = J.lineaDe(p.alto);
  p.cosas.push({ id: p.siguienteId++, tipo, x, y: linea - 0.5, vy: 60, giro: 0, vgiro: 0, perdida: false, atrapada: false });
  p.espera = 99;
}

test('atrapar algo rico: suma 10 × el multiplicador, sube la racha y la cosa desaparece', () => {
  const p = J.crearPartida({ alto: ALTO });
  poner(p, 'tomate', 50);
  const ev = J.avanzar(p, 0.02);
  assert.equal(p.puntos, 10);
  assert.equal(p.racha, 1);
  assert.equal(p.atrapadas, 1);
  assert.equal(ev[0].tipo, 'atrapa');
  assert.equal(ev[0].cosa, 'tomate');
  assert.equal(p.cosas.length, 0);
  assert.ok(p.efectos.some((e) => e.tipo === 'puntos' && e.texto === '+10'));
});

test('el multiplicador sube cada 5 seguidas (x1 a x5) y no pasa de x5', () => {
  assert.deepEqual([0, 4, 5, 9, 10, 15, 19, 20, 99].map(J.multiplicadorDe), [1, 1, 2, 2, 3, 4, 4, 5, 5]);
  const p = J.crearPartida({ alto: ALTO });
  const sube = [];
  for (let i = 0; i < 25; i++) {
    poner(p, 'pan', 50);
    for (const e of J.avanzar(p, 0.02)) if (e.tipo === 'atrapa') sube.push(e.subeMultiplicador);
  }
  assert.equal(p.racha, 25);
  assert.deepEqual(sube.map((s, i) => (s ? i + 1 : 0)).filter(Boolean), [5, 10, 15, 20], 'solo avisa las 4 veces que de verdad sube');
});

test('dejar caer algo rico rompe la racha; 4 seguidas sin atrapar nada cuestan un corazón', () => {
  const p = J.crearPartida({ alto: ALTO });
  for (let i = 0; i < 3; i++) {
    poner(p, 'huevo', 50);
    J.avanzar(p, 0.02);
  }
  assert.equal(p.racha, 3);
  p.x = 10;
  p.objetivo = 10;
  poner(p, 'limon', 90);
  const ev = J.avanzar(p, 0.02);
  assert.equal(p.racha, 0);
  assert.ok(ev.some((e) => e.tipo === 'falla' && e.rachaPerdida === 3));
  assert.equal(p.vidas, 3, 'una sola no cuesta corazón');
  for (let i = 0; i < 3; i++) {
    poner(p, 'limon', 90);
    J.avanzar(p, 0.02);
  }
  assert.equal(p.vidas, 2, 'la cuarta seguida sí');
  assert.equal(p.fallosSeguidos, 0);
  // atrapar algo en medio reinicia la cuenta
  poner(p, 'limon', 90);
  J.avanzar(p, 0.02);
  poner(p, 'limon', 90);
  J.avanzar(p, 0.02);
  poner(p, 'huevo', p.x);
  J.avanzar(p, 0.02);
  assert.equal(p.fallosSeguidos, 0);
});

test('una nube quita un corazón y la racha; con 0 corazones la partida termina y ya no avanza', () => {
  const p = J.crearPartida({ alto: ALTO });
  poner(p, 'huevo', 50);
  J.avanzar(p, 0.02);
  assert.equal(p.racha, 1);
  poner(p, 'nube', 50);
  const ev = J.avanzar(p, 0.02);
  assert.ok(ev.some((e) => e.tipo === 'golpe'));
  assert.equal(p.vidas, 2);
  assert.equal(p.racha, 0);
  poner(p, 'nube', 50);
  J.avanzar(p, 0.02);
  poner(p, 'nube', 50);
  const fin = J.avanzar(p, 0.02);
  assert.equal(p.vidas, 0);
  assert.equal(p.terminada, true);
  assert.ok(fin.some((e) => e.tipo === 'fin'));
  const puntos = p.puntos;
  assert.deepEqual(J.avanzar(p, 0.05), []);
  assert.equal(p.puntos, puntos);
});

test('una nube que se deja pasar no cuesta nada', () => {
  const p = J.crearPartida({ alto: ALTO });
  p.x = 10;
  p.objetivo = 10;
  poner(p, 'nube', 90);
  const ev = J.avanzar(p, 0.02);
  assert.deepEqual(ev, []);
  assert.equal(p.vidas, 3);
  assert.equal(p.fallosSeguidos, 0);
});

test('la estrella dorada da 50 puntos y «modo dulce»: el doble de puntos y todo cae más lento, por 7 segundos', () => {
  const p = J.crearPartida({ alto: ALTO });
  poner(p, 'estrella', 50);
  const ev = J.avanzar(p, 0.02);
  assert.ok(ev.some((e) => e.tipo === 'dorada'));
  assert.equal(p.puntos, 50);
  assert.ok(J.estaEnModoDulce(p));
  poner(p, 'pan', 50);
  J.avanzar(p, 0.02);
  assert.equal(p.puntos, 50 + 20, 'x2');
  for (let i = 0; i < 160; i++) J.avanzar(p, 0.05);
  assert.ok(!J.estaEnModoDulce(p), 'se acaba solo');
});

test('un corazón regala una vida (hasta 3) y 25 puntos', () => {
  const p = J.crearPartida({ alto: ALTO });
  p.vidas = 1;
  poner(p, 'corazon', 50);
  const ev = J.avanzar(p, 0.02);
  assert.ok(ev.some((e) => e.tipo === 'vida'));
  assert.equal(p.vidas, 2);
  assert.equal(p.puntos, 25);
  p.vidas = 3;
  poner(p, 'corazon', 50);
  J.avanzar(p, 0.02);
  assert.equal(p.vidas, 3, 'no pasa de 3');
});

test('cada 12 cosas atrapadas sube de nivel y avisa; el juego se vuelve más rápido, con más nubes', () => {
  const p = J.crearPartida({ alto: ALTO });
  const niveles = [];
  for (let i = 0; i < 24; i++) {
    poner(p, 'mango', 50);
    for (const e of J.avanzar(p, 0.02)) if (e.tipo === 'nivel') niveles.push(e.nivel);
  }
  assert.deepEqual(niveles, [2, 3]);
  assert.equal(J.nivelDe(0), 1);
  assert.equal(J.nivelDe(11), 1);
  assert.equal(J.nivelDe(12), 2);
  for (let n = 1; n < 30; n++) {
    assert.ok(J.segundosDeCaida(n + 1) <= J.segundosDeCaida(n));
    assert.ok(J.segundosEntreCosas(n + 1) <= J.segundosEntreCosas(n));
    assert.ok(J.proporcionDeNubes(n + 1) >= J.proporcionDeNubes(n));
  }
  assert.ok(J.segundosDeCaida(99) >= 1.5 && J.segundosEntreCosas(99) >= 0.42 && J.proporcionDeNubes(99) <= 0.3, 'tienen tope: siempre se puede jugar');
});

test('si la pantalla se traba (cuadro de 2 segundos) no se salta nada: el avance se limita a 0.05 s', () => {
  const p = J.crearPartida({ alto: ALTO });
  poner(p, 'tomate', 50);
  const y0 = p.cosas[0].y;
  J.avanzar(p, 2);
  assert.ok(Math.abs(p.tiempo - 0.05) < 1e-9);
  assert.ok(p.cosas.length === 0 || p.cosas[0].y - y0 <= 60 * 0.05 + 1e-9);
  assert.deepEqual(J.avanzar(p, -1), []);
  assert.deepEqual(J.avanzar(p, 0), []);
});

test('un jugador bueno aguanta bastante y lo que cae nunca se queda para siempre en pantalla', () => {
  const { p, t } = jugar({ semilla: 3, vel: 130, maxSeg: 150 });
  assert.ok(p.puntos > 500, `puntos ${p.puntos}`);
  assert.ok(t > 60 || p.terminada);
  assert.ok(p.cosas.length < 25, 'se limpian las que salen de la pantalla');
  assert.ok(p.efectos.length <= 16);
});

test('un jugador que se queda quieto pierde pronto (no se puede ganar sin moverse)', () => {
  const p = J.crearPartida({ alto: ALTO, semilla: 11 });
  let t = 0;
  while (!p.terminada && t < 300) {
    J.avanzar(p, 1 / 60);
    t += 1 / 60;
  }
  assert.ok(p.terminada, 'la partida termina sola');
  assert.ok(t < 120, `tardó ${t.toFixed(0)} s`);
});

test('el fin de la partida deja los datos de la partida ya contados', () => {
  const { p, eventos } = jugar({ semilla: 5, vel: 40, maxSeg: 400 });
  assert.ok(p.terminada);
  assert.equal(eventos.filter((e) => e.tipo === 'fin').length, 1, 'solo avisa el fin una vez');
  assert.ok(p.atrapadas >= p.mejorRacha);
});

/* ───────── rangos y lo que se guarda ───────── */

test('los rangos suben con el récord, cada uno con un objeto distinto para Boti, y la barra de avance va de 0 a 1', () => {
  assert.deepEqual(J.RANGOS.map((r) => r.pose), ['saludo', 'cocina', 'palma', 'fiesta', 'megafono']);
  assert.equal(J.rangoDe(0).nombre, 'Bolsita nueva');
  assert.equal(J.rangoDe(299).nombre, 'Bolsita nueva');
  assert.equal(J.rangoDe(300).nombre, 'Mandadero');
  assert.equal(J.rangoDe(99999).nombre, 'Rey del mercado');
  assert.equal(J.siguienteRango(0).nombre, 'Mandadero');
  assert.equal(J.siguienteRango(99999), null);
  assert.equal(J.avanceDeRango(0), 0);
  assert.equal(J.avanceDeRango(150), 0.5);
  assert.equal(J.avanceDeRango(99999), 1);
  for (let i = 1; i < J.RANGOS.length; i++) assert.ok(J.RANGOS[i].desde > J.RANGOS[i - 1].desde);
});

test('leerEstadistica: lo dañado o raro se vuelve cero, nunca falla', () => {
  assert.deepEqual(J.leerEstadistica(null), J.ESTADISTICA_VACIA);
  assert.deepEqual(J.leerEstadistica('{{no es json'), J.ESTADISTICA_VACIA);
  assert.deepEqual(J.leerEstadistica(JSON.stringify({ record: 'mucho', partidas: -4, atrapadas: NaN, mejorRacha: 12.9 })), { record: 0, partidas: 0, atrapadas: 0, mejorRacha: 12 });
  assert.deepEqual(J.leerEstadistica(JSON.stringify({ record: 450, partidas: 3, atrapadas: 80, mejorRacha: 14 })), { record: 450, partidas: 3, atrapadas: 80, mejorRacha: 14 });
});

test('registrarPartida: guarda el mejor récord, suma partidas y avisa si es récord nuevo o si subió de rango', () => {
  const a = J.registrarPartida(J.ESTADISTICA_VACIA, { puntos: 320, atrapadas: 30, mejorRacha: 9 });
  assert.equal(a.nuevoRecord, true);
  assert.equal(a.rangoNuevo?.nombre, 'Mandadero');
  assert.deepEqual(a.estadistica, { record: 320, partidas: 1, atrapadas: 30, mejorRacha: 9 });
  const b = J.registrarPartida(a.estadistica, { puntos: 100, atrapadas: 10, mejorRacha: 4 });
  assert.equal(b.nuevoRecord, false);
  assert.equal(b.rangoNuevo, null);
  assert.deepEqual(b.estadistica, { record: 320, partidas: 2, atrapadas: 40, mejorRacha: 9 });
  const c = J.registrarPartida(b.estadistica, { puntos: 330, atrapadas: 5, mejorRacha: 20 });
  assert.equal(c.nuevoRecord, true);
  assert.equal(c.rangoNuevo, null, 'sigue en el mismo rango');
  assert.equal(c.estadistica.mejorRacha, 20);
});

/* ───────── el juego de verdad no necesita internet ───────── */

test('el juego y sus dibujos no usan internet ni imágenes de fuera; la ruta se puede abrir sin cuenta', () => {
  for (const f of ['src/app/juego.tsx', 'src/ui/CosasDelJuego.tsx', 'src/lib/juegoBoti.ts']) {
    const t = leer(f);
    assert.ok(!/fetch\(|supabase|https?:\/\/|uri:\s*['"]http|require\(['"][^'"]*\.(png|jpg|jpeg|gif|webp)/i.test(t.replace(/\/\*[\s\S]*?\*\//g, '')), `${f} no debe usar red ni imágenes`);
  }
  const layout = leer('src/app/_layout.tsx');
  assert.match(layout, /PANTALLAS_PUBLICAS = new Set\(\[[^\]]*'juego'/, 'se puede jugar sin haber iniciado sesión');
  assert.match(layout, /router\.push\('\/juego'\)/, 'el aviso de sin señal trae el botón «Jugar»');
});

test('hay accesos al juego: el aviso de sin señal, el globo de Boti y Perfil → Boti', () => {
  assert.match(leer('src/ui/BotiCompania.tsx'), /ruta: '\/juego'/);
  assert.match(leer('src/ui/BotiAjustes.tsx'), /router\.push\('\/juego'\)/);
  assert.ok(existsSync('src/app/juego.tsx'));
});

/* ───────── el juego se ofrece solo sin internet (y en Perfil) ───────── */

import { readdirSync, statSync } from 'node:fs';

function archivosDe(dir) {
  return readdirSync(new URL('../' + dir, import.meta.url)).flatMap((n) => {
    const ruta = `${dir}/${n}`;
    return statSync(new URL('../' + ruta, import.meta.url)).isDirectory() ? archivosDe(ruta) : [ruta];
  });
}

test('el juego solo se ofrece cuando no hay internet; con internet solo está en Perfil → Boti', () => {
  const quienLoPropone = archivosDe('src').filter((f) => /\.(tsx?|ts)$/.test(f) && f !== 'src/app/juego.tsx' && /['"`]\/juego['"`]/.test(leer(f)));
  // «Regalitos de Boti» también lleva al juego, pero a esa pantalla solo se llega desde Perfil → Boti o desde el propio juego
  assert.deepEqual(quienLoPropone.sort(), ['src/app/_layout.tsx', 'src/app/regalitos.tsx', 'src/ui/BotiAjustes.tsx', 'src/ui/BotiCompania.tsx']);
  const quienLlevaARegalitos = archivosDe('src').filter((f) => /\.(tsx?|ts)$/.test(f) && f !== 'src/app/regalitos.tsx' && /['"`]\/regalitos['"`]/.test(leer(f)));
  assert.deepEqual(quienLlevaARegalitos.sort(), ['src/app/juego.tsx', 'src/ui/BotiAjustes.tsx'], 'ni el aviso de sin señal ni el globo de Boti llevan a los regalitos');

  // el aviso de arriba y su botón «Jugar» solo existen con `sinInternet`
  const layout = leer('src/app/_layout.tsx');
  const aviso = layout.slice(layout.indexOf('{sinInternet ? ('), layout.indexOf('<SafeAreaInsetsContext.Provider'));
  assert.ok(aviso.includes("router.push('/juego')"), 'el botón está dentro del aviso de sin señal');
  assert.equal(layout.split("router.push('/juego')").length - 1, 1, 'y no hay otro botón');

  // el globo de Boti que ofrece jugar solo sale con `sinInternet`
  const compania = leer('src/ui/BotiCompania.tsx');
  const bloque = compania.slice(compania.indexOf('if (sinInternet && !yaAvisoRed.current) {'), compania.indexOf('if (!sinInternet && yaAvisoRed.current) {'));
  assert.ok(bloque.includes("ruta: '/juego'"), 'el globo con «Jugar» está dentro de «sin internet»');
  assert.equal(compania.split("'/juego'").length - 1, 1, 'y no hay otra oferta');

  // lo demás que dice Boti (consejos, recomendaciones, saludos) no habla del juego
  for (const f of ['src/data/botiConsejos.ts', 'src/lib/botiEntorno.ts', 'src/ui/BotiEntorno.tsx']) assert.ok(!/jug(ar|amos|uego)/i.test(leer(f).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')), `${f} no ofrece el juego`);
});
