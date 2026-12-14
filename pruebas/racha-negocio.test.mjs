/**
 * Pruebas de la racha «Negocio al día» (src/lib/rachaNegocio.ts y supabase/actualizacion-v2-racha.sql): cómo sube y se
 * perdona un día, los niveles, el sello que ven los clientes, y que nadie pueda escribir la racha desde la app.
 * La cuenta está dos veces (en TypeScript y en SQL); aquí se prueba la de TypeScript con las mismas secuencias que
 * se comprobaron en la base de datos, y que el SQL diga lo que debe.
 * Se corren con:  npm test   (Node 22.18 o más nuevo).
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';

register('./ayuda/extension-ts.mjs', import.meta.url);
const R = await import('../src/lib/rachaNegocio.ts');
const N = await import('../src/lib/nube.ts');

const leer = (r) => readFileSync(new URL('../' + r, import.meta.url), 'utf8');
const BASE = '2026-12-01';
const dia = (n) => R.sumaDias(BASE, n - 1); // el día 1 es el 1 de diciembre

/** Va marcando cada día de la lista y devuelve cómo queda. */
const correr = (dias) => dias.reduce((e, n) => R.marcarDia(e, dia(n)), R.RACHA_VACIA);

test('fechas: hora de México, letras y sumas', () => {
  assert.equal(R.diaDeHoy(Date.UTC(2026, 11, 14, 5, 59, 59)), '2026-12-13');
  assert.equal(R.diaDeHoy(Date.UTC(2026, 11, 14, 6, 0, 0)), '2026-12-14');
  assert.equal(R.letraDeDia('2026-12-14'), 'L');
  assert.equal(R.nombreDeDia('2026-12-14'), 'lunes');
  assert.equal(R.letraDeDia('2026-12-20'), 'D');
  assert.equal(R.sumaDias('2026-12-31', 1), '2027-01-01');
  assert.equal(R.sumaDias('2028-02-28', 1), '2028-02-29');
  assert.equal(R.restaDias('2026-12-14', '2026-12-01'), 13);
  assert.equal(R.sumaDias('no es fecha', 3), 'no es fecha');
});

test('la racha sube un día a la vez y se queda si es el mismo día', () => {
  const a = correr([1, 2, 3, 4]);
  assert.deepEqual(a, { racha: 4, mejor: 4, ultimo: dia(4), descanso: null });
  const repetido = R.marcarDia(a, dia(4));
  assert.deepEqual(repetido, a);
  assert.deepEqual(correr([1, 1, 1]), { racha: 1, mejor: 1, ultimo: dia(1), descanso: null });
  // una fecha rota no cambia nada
  assert.deepEqual(R.marcarDia(a, 'hoy'), a);
});

test('Boti perdona UN día, pero solo uno cada 7', () => {
  // falta el día 3: se perdona
  assert.deepEqual(correr([1, 2, 4]), { racha: 3, mejor: 3, ultimo: dia(4), descanso: dia(3) });
  // falta el 3 (perdonado) y también el 5: ya no hay otro perdón tan pronto, se rompe
  assert.deepEqual(correr([1, 2, 4, 6]), { racha: 1, mejor: 3, ultimo: dia(6), descanso: dia(3) });
  // pasada una semana vuelve a haber perdón: faltan el 3 y el 11 (8 días de diferencia)
  const larga = correr([1, 2, 4, 5, 6, 7, 8, 9, 10, 12]);
  assert.deepEqual(larga, { racha: 10, mejor: 10, ultimo: dia(12), descanso: dia(11) });
  // a justo 7 días de diferencia sí se puede; a 6 no
  assert.equal(correr([1, 2, 4, 5, 6, 7, 8, 9, 11]).racha, 9, 'descansos en 3 y 10: 7 días → perdona');
  assert.equal(correr([1, 2, 4, 5, 6, 7, 8, 10]).racha, 1, 'descansos en 3 y 9: 6 días → se rompe');
});

test('si faltan dos días o más, empieza otra racha (y se guarda la mejor)', () => {
  assert.deepEqual(correr([1, 4]), { racha: 1, mejor: 1, ultimo: dia(4), descanso: null });
  assert.deepEqual(correr([1, 2, 3, 4, 5, 9]), { racha: 1, mejor: 5, ultimo: dia(9), descanso: null });
});

test('rachaViva: cuánto dura la racha sin actualizar', () => {
  const e = correr([1, 2, 3, 4]);
  assert.equal(R.rachaViva(e, dia(4)), 4, 'hoy ya contó');
  assert.equal(R.rachaViva(e, dia(5)), 4, 'todavía hay tiempo hoy');
  assert.equal(R.rachaViva(e, dia(6)), 4, 'ayer falta, pero Boti lo perdona');
  assert.equal(R.rachaViva(e, dia(7)), 0, 'dos días sin actualizar: se rompió');
  const usado = correr([1, 2, 4]); // el descanso ya se gastó en el 3
  assert.equal(R.rachaViva(usado, dia(5)), 3);
  assert.equal(R.rachaViva(usado, dia(6)), 0, 'no hay otro perdón tan pronto');
  assert.equal(R.rachaViva(R.RACHA_VACIA, dia(1)), 0);
  assert.equal(R.rachaViva({ racha: 5, mejor: 5, ultimo: null, descanso: null }, dia(1)), 0);
});

test('niveles: 1 Arrancando, 3 Al día, 7 Constante, 14 Confiable, 30 De toda confianza', () => {
  assert.equal(R.nivelDe(0), null);
  const nombres = [
    [1, 'Arrancando'],
    [2, 'Arrancando'],
    [3, 'Al día'],
    [6, 'Al día'],
    [7, 'Constante'],
    [13, 'Constante'],
    [14, 'Confiable'],
    [29, 'Confiable'],
    [30, 'De toda confianza'],
    [400, 'De toda confianza'],
  ];
  for (const [racha, nombre] of nombres) assert.equal(R.nivelDe(racha).nombre, nombre, `racha ${racha}`);
  assert.equal(R.siguienteNivel(0).nombre, 'Arrancando');
  assert.equal(R.siguienteNivel(3).nombre, 'Constante');
  assert.equal(R.siguienteNivel(30), null);
  assert.equal(R.nivelNuevo(2, 3).nombre, 'Al día');
  assert.equal(R.nivelNuevo(3, 4), null);
  assert.equal(R.nivelNuevo(0, 1).nombre, 'Arrancando');
  assert.equal(R.nivelNuevo(5, 2), null);
  assert.equal(R.DIAS_PARA_SELLO, 3);
  assert.equal(R.DIAS_ENTRE_DESCANSOS, 7);
});

test('vistaDeRacha: lo que ve el comerciante', () => {
  const sin = R.vistaDeRacha(R.RACHA_VACIA, dia(1));
  assert.equal(sin.situacion, 'sin-racha');
  assert.equal(sin.racha, 0);
  assert.equal(sin.avance, 0);
  const hoyListo = R.vistaDeRacha(correr([1, 2, 3, 4]), dia(4));
  assert.equal(hoyListo.situacion, 'hoy-listo');
  assert.equal(hoyListo.nivel.nombre, 'Al día');
  assert.equal(hoyListo.siguiente.nombre, 'Constante');
  assert.equal(hoyListo.faltan, 3);
  assert.equal(hoyListo.avance, 0.25);
  assert.equal(R.vistaDeRacha(correr([1, 2, 3, 4]), dia(5)).situacion, 'falta-hoy');
  assert.equal(R.vistaDeRacha(correr([1, 2, 3, 4]), dia(6)).situacion, 'descanso');
  const rota = R.vistaDeRacha(correr([1, 2, 3, 4]), dia(9));
  assert.equal(rota.situacion, 'sin-racha');
  assert.equal(rota.mejor, 4);
  assert.match(rota.mensaje, /4 días/);
  const tope = R.vistaDeRacha({ racha: 35, mejor: 35, ultimo: dia(40), descanso: null }, dia(40));
  assert.equal(tope.siguiente, null);
  assert.equal(tope.avance, 1);
  assert.equal(tope.faltan, 0);
  for (const v of [sin, hoyListo, rota, tope]) assert.ok(v.mensaje.length > 10);
});

test('semanaDe: siete días terminando hoy', () => {
  const e = correr([1, 2, 4, 5, 6, 7]);
  const s = R.semanaDe(e, dia(7), null);
  assert.equal(s.length, 7);
  assert.equal(s[6].dia, dia(7));
  assert.equal(s[6].hoy, true);
  assert.equal(s.filter((d) => d.hoy).length, 1);
  assert.deepEqual(
    s.map((d) => (d.hecho ? 'x' : d.descanso ? 'z' : '.')),
    ['x', 'x', 'z', 'x', 'x', 'x', 'x'],
  );
  // con la lista de días de la base de datos manda esa lista
  const conLista = R.semanaDe(e, dia(7), [dia(7), dia(6)]);
  assert.deepEqual(
    conLista.map((d) => d.hecho),
    [false, false, false, false, false, true, true],
  );
  // el día de descanso nunca se marca como hecho
  assert.ok(s.every((d) => !(d.hecho && d.descanso)));
});

test('selloDe: los clientes lo ven desde los 3 días, y se quita si la racha se rompe', () => {
  assert.equal(R.selloDe(correr([1, 2]), dia(2)), null);
  const s = R.selloDe(correr([1, 2, 3]), dia(3));
  assert.equal(s.dias, 3);
  assert.equal(s.nivel.nombre, 'Al día');
  assert.equal(s.cuando, 'hoy');
  assert.equal(R.selloDe(correr([1, 2, 3]), dia(4)).cuando, 'ayer');
  assert.equal(R.selloDe(correr([1, 2, 3]), dia(5)).cuando, '', 'con el perdón de Boti');
  assert.equal(R.selloDe(correr([1, 2, 3]), dia(6)), null, 'racha rota');
  assert.equal(R.selloDe(R.RACHA_VACIA, dia(1)), null);
  assert.match(R.textoDeSello(s), /3 días seguidos/);
  assert.match(R.textoDeSello(s), /hoy/);
});

test('estadoDeFila: lo que llega de la base de datos (o de una base vieja sin esas columnas)', () => {
  assert.deepEqual(R.estadoDeFila(null), R.RACHA_VACIA);
  assert.deepEqual(R.estadoDeFila({}), R.RACHA_VACIA);
  assert.deepEqual(R.estadoDeFila({ racha_dias: 4, racha_mejor: 9, racha_ultimo: '2026-12-14', racha_descanso: '2026-12-12' }), { racha: 4, mejor: 9, ultimo: '2026-12-14', descanso: '2026-12-12' });
  // fecha con hora, números como texto, negativos, basura
  assert.equal(R.estadoDeFila({ racha_dias: 2, racha_ultimo: '2026-12-14T00:00:00+00:00' }).ultimo, '2026-12-14');
  assert.equal(R.estadoDeFila({ racha_dias: -3 }).racha, 0);
  assert.equal(R.estadoDeFila({ racha_dias: 'mucho', racha_ultimo: 'ayer' }).ultimo, null);
  assert.ok(R.estadoDeFila({ racha_dias: 1e15 }).racha <= 100000);
  // el negocio de la app la trae
  const n = N.negocioDeFila({ id: 'x', nombre: 'Tiendita', creado: '2026-12-01T00:00:00Z', racha_dias: 5, racha_mejor: 5, racha_ultimo: '2026-12-14', racha_descanso: null });
  assert.equal(n.racha.racha, 5);
  // una base de datos sin las columnas: no hay racha (y la app no muestra la tarjeta ni el sello)
  const viejo = N.negocioDeFila({ id: 'y', nombre: 'Tiendita', creado: '2026-12-01T00:00:00Z' });
  assert.equal(viejo.racha, undefined);
});

test('desde la app nadie puede escribir la racha', () => {
  const fila = N.filaDeCambioNegocio({ nombre: 'Otro', racha: { racha: 99, mejor: 99, ultimo: '2026-12-14', descanso: null } });
  assert.ok(!Object.keys(fila).some((k) => k.startsWith('racha')), 'filaDeCambioNegocio no debe mandar la racha');
  const fuente = ['src/lib/nube.ts', 'src/store.tsx', 'src/ui/NegocioAlDia.tsx'].filter((f) => existsSync(new URL('../' + f, import.meta.url)));
  for (const f of fuente) {
    const t = leer(f);
    assert.ok(!/\.(update|insert|upsert)\(\s*\{[^}]*racha_/s.test(t), `${f} escribe la racha`);
  }
  const sql = leer('supabase/actualizacion-v2-racha.sql');
  assert.ok(!/grant\s+(update|insert|delete)[^;]*negocios[^;]*racha/i.test(sql), 'las columnas de racha no se abren a la edición');
  assert.ok(!/grant\s+(insert|update|delete)\s+on\s+table\s+public\.negocio_dias_al_dia/i.test(sql));
});

test('el SQL de la racha: solo agrega, cuida quién llama y se arma con el resto', () => {
  const sql = leer('supabase/actualizacion-v2-racha.sql');
  for (const c of ['racha_dias', 'racha_mejor', 'racha_ultimo', 'racha_descanso']) assert.ok(new RegExp(`add column if not exists ${c}\\b`).test(sql), c);
  assert.ok(!/\b(drop|truncate)\b/i.test(sql.replace(/--.*$/gm, '')), 'no debe borrar nada');
  assert.ok(/alter table public\.negocio_dias_al_dia enable row level security/.test(sql));
  assert.ok(/dueno_id = auth\.uid\(\)/.test(sql));
  // todas las funciones con permisos del sistema fijan su search_path
  const funciones = sql.match(/create or replace function[\s\S]*?\$\$;?/g) ?? [];
  assert.ok(funciones.length >= 6, 'se esperaban las seis funciones');
  for (const f of funciones) if (/security definer/.test(f)) assert.ok(/set search_path = public/.test(f), 'falta search_path en una función security definer');
  assert.ok(/perform public\._limite\('confirmar_al_dia', 30, 3600\)/.test(sql));
  assert.ok(/America\/Mexico_City/.test(sql));
  assert.ok(/from public, anon, authenticated/.test(sql));
  assert.ok(/grant execute on function public\.confirmar_al_dia\(\) to authenticated/.test(sql));
  assert.ok(!/grant execute on function public\._marcar_al_dia/i.test(sql), 'solo confirmar_al_dia se abre a la app');
  // los borradores no cuentan
  assert.ok(/coalesce\(new\.borrador, false\)/.test(sql));
  // la cuenta en SQL dice lo mismo que la de TypeScript: perdona un día cada 7
  assert.ok(/v_brecha = 2/.test(sql) && />= 7/.test(sql));
  assert.equal(R.DIAS_ENTRE_DESCANSOS, 7);
  const todo = leer('supabase/actualizacion-v2-todo.sql');
  assert.ok(todo.includes('_racha_siguiente') && todo.includes('confirmar_al_dia'), 'actualizacion-v2-todo.sql debe traer la racha (corre node scripts/armar-sql-v2.cjs)');
});

test('la app muestra la racha: tarjeta del comerciante y sello para los clientes', () => {
  assert.ok(leer('src/app/comerciante/index.tsx').includes('<NegocioAlDia />'));
  assert.ok(leer('src/ui/NegocioCard.tsx').includes('SelloChico'));
  assert.ok(leer('src/app/negocio/[id].tsx').includes('SelloGrande'));
  const tarjeta = leer('src/ui/NegocioAlDia.tsx');
  assert.ok(tarjeta.includes("supabase.rpc('confirmar_al_dia')"));
  assert.ok(tarjeta.includes('useSinMovimiento'), 'debe respetar reducir movimiento');
  // sin racha de por medio, un negocio sin dueño o de una base vieja no muestra sello
  assert.equal(R.selloDe(R.estadoDeFila({}), dia(5)), null);
});
