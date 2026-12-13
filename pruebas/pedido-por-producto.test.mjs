/**
 * Pruebas del «pedido por producto»: cuando al negocio le falta algo de un pedido, lo revisa producto por producto y el cliente decide.
 * Se corren con:  npm test   (necesita Node 22.18 o más nuevo; GitHub las corre solo en cada subida).
 *
 * Cubren: los cálculos de la app (totales con el descuento de cliente frecuente, qué pasa al mandar los cambios), cómo se leen las
 * columnas nuevas, los avisos, y que la app y la base de datos hablen igual (nombres de funciones y de parámetros, reglas que se
 * repiten en los dos lados, permisos). Las reglas de verdad se probaron además contra la base de datos real, con pedidos de
 * mentira que se deshicieron solos (11 escenarios).
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';

register('./ayuda/extension-ts.mjs', import.meta.url);
const P = await import('../src/lib/pedidos.ts');
const N = await import('../src/lib/nube.ts');

const leer = (ruta) => readFileSync(new URL('../' + ruta, import.meta.url), 'utf8');
const SQL = leer('supabase/actualizacion-v2-pedido-por-producto.sql');
const SQL_TODO = leer('supabase/actualizacion-v2-todo.sql');
const STORE = leer('src/store.tsx');
const CARRITO = leer('src/app/carrito.tsx');
const PANTALLA = leer('src/app/pedido/[id].tsx');

/** Un pedido de ejemplo con lo mínimo que usan las funciones. */
const pedido = (extra = {}) => ({
  id: 'p1',
  codigo: 'P-ABCDE',
  negocioId: 'n1',
  clienteId: 'c1',
  clienteNombre: 'Ana López',
  clienteTelefono: '',
  estado: 'pendiente',
  entrega: 'recoger',
  pago: 'en_persona',
  pagoEstado: 'por_pagar',
  items: 3,
  subtotal: 260,
  descuentoPct: 10,
  descuento: 26,
  total: 234,
  siFalta: 'avisame',
  revision: 'ninguna',
  revisiones: 0,
  cambios: [],
  creado: 0,
  actualizado: 0,
  ...extra,
});

/** Las mismas líneas de la prueba contra la base de datos: A $100 ×1, B $50 ×2, C $60 ×1 (total 260; con 10% → 234). */
const lineas = [
  { id: 'la', nombre: 'A', unidad: 'kg', precio: 100, cantidad: 1 },
  { id: 'lb', nombre: 'B', unidad: 'kg', precio: 50, cantidad: 2 },
  { id: 'lc', nombre: 'C', unidad: 'kg', precio: 60, cantidad: 1 },
];
const cambioD = { tipo: 'cambio', productoId: 'pd', nombre: 'D', unidad: 'kg', precio: 40, cantidad: 1 };
const cambioE = { tipo: 'cambio', productoId: 'pe', nombre: 'E', unidad: 'kg', precio: 200, cantidad: 1 };

/* ───────── totales ───────── */

test('los totales con cambios salen igual que en la base de datos (S3 de las pruebas: 81)', () => {
  const d = { la: { tipo: 'sin_existencia' }, lb: { tipo: 'parcial', cantidad: 1 }, lc: cambioD };
  const t = P.totalesDeRevision(lineas, d, 10);
  assert.deepEqual({ sub: t.subtotal, desc: t.descuento, total: t.total, quedan: t.quedan }, { sub: 90, desc: 9, total: 81, quedan: 2 });
});

test('«solo lo que sí hay» rechaza los cambios por otro producto (S4: 90)', () => {
  const d = { la: { tipo: 'sin_existencia' }, lc: cambioD };
  assert.equal(P.totalesDeRevision(lineas, d, 10, 'todo').total, 0.9 * (50 * 2 + 40));
  const t = P.totalesDeRevision(lineas, d, 10, 'solo_disponible');
  assert.equal(t.total, 90);
  assert.equal(t.quedan, 1);
});

test('sin decisiones el total no cambia', () => {
  assert.equal(P.totalesDeRevision(lineas, {}, 10).total, 234);
  assert.equal(P.totalesDeRevision(lineas, { la: { tipo: 'hay' } }, 10).total, 234);
});

test('si se quita todo no queda nada', () => {
  const d = { la: { tipo: 'sin_existencia' }, lb: { tipo: 'sin_existencia' }, lc: { tipo: 'sin_existencia' } };
  const t = P.totalesDeRevision(lineas, d, 10);
  assert.equal(t.quedan, 0);
  assert.equal(t.total, 0);
});

/* ───────── qué pasa al mandar los cambios (igual que pedido_proponer_cambios) ───────── */

test('qué pasa según lo que el cliente pidió para cuando falte algo', () => {
  const r = (siFalta, d) => P.resultadoDeRevision(siFalta, lineas, d);
  const sin = { la: { tipo: 'sin_existencia' } };
  const parcial = { lb: { tipo: 'parcial', cantidad: 1 } };
  assert.equal(r('avisame', {}), 'sin_cambios');
  assert.equal(r('avisame', { la: { tipo: 'hay' } }), 'sin_cambios');
  assert.equal(r('avisame', sin), 'espera_cliente');
  assert.equal(r('cancelar', sin), 'cancela_cliente');
  assert.equal(r('quitar', { ...sin, ...parcial }), 'aplica_solo');
  assert.equal(r('quitar', { lc: cambioD }), 'espera_cliente', 'con «quitar», cambiar por otro producto sí se le pregunta');
  assert.equal(r('parecido', { lc: cambioD }), 'aplica_solo', 'D ($40) es más barato que C ($60): se aplica solo');
  assert.equal(r('parecido', { la: cambioE }), 'espera_cliente', 'E ($200) es más caro que A ($100): se le pregunta');
  assert.equal(r('parecido', { ...sin }), 'espera_cliente', 'con «algo parecido», quitar un producto sí se le pregunta');
  assert.equal(r('parecido', { lc: cambioD, lb: { tipo: 'parcial', cantidad: 1 } }), 'espera_cliente');
  const todo = { la: { tipo: 'sin_existencia' }, lb: { tipo: 'sin_existencia' }, lc: { tipo: 'sin_existencia' } };
  for (const s of ['avisame', 'parecido', 'quitar', 'cancelar']) assert.equal(r(s, todo), 'cancela_vacio', `si no queda nada, se cancela (${s})`);
});

test('lo que se manda a la base de datos solo trae las líneas que cambian', () => {
  const d = { la: { tipo: 'hay' }, lb: { tipo: 'parcial', cantidad: 1.005 }, lc: cambioD };
  assert.deepEqual(P.cambiosParaEnviar(d), [
    { linea: 'lb', tipo: 'parcial', cantidad: 1.01 },
    { linea: 'lc', tipo: 'cambio', productoId: 'pd', cantidad: 1 },
  ]);
  assert.deepEqual(P.cambiosParaEnviar({ la: { tipo: 'sin_existencia' } }), [{ linea: 'la', tipo: 'sin_existencia' }]);
});

/* ───────── textos ───────── */

test('los textos de los cambios dicen lo mismo que los avisos del chat que arma la base de datos', () => {
  assert.equal(P.textoCambio({ tipo: 'sin_existencia', nombre: 'A', unidad: 'kg', antes: 1 }), 'A: ya no hay');
  assert.equal(P.textoCambio({ tipo: 'parcial', nombre: 'B', unidad: 'kg', antes: 2, despues: 1 }), 'B: solo hay 1 (pediste 2)');
  assert.equal(P.textoCambio({ tipo: 'cambio', nombre: 'C', unidad: 'kg', antes: 1, porNombre: 'D', porUnidad: 'kg', porCantidad: 1, porPrecio: 40 }), 'C → D (1 kg a $40)');
  assert.equal(P.textoPropuesta({ unidad: 'kg', propuesta: { tipo: 'sin_existencia' } }), 'Ya no hay');
  assert.equal(P.textoPropuesta({ unidad: 'kg', propuesta: { tipo: 'parcial', cantidad: 1.5 } }), 'Solo hay 1 ½ kg');
  assert.equal(P.textoPropuesta({ unidad: 'kg' }), null);
  // el aviso de la base de datos dice «solo hay N (pediste M)» y «X → Y (… a $…)»
  assert.ok(SQL.includes("': solo hay '") && SQL.includes("' (pediste '") && SQL.includes("' → '") && SQL.includes("': ya no hay'"));
});

test('el estado dice lo correcto según quién mira', () => {
  const e = (extra, quien) => P.etiquetaEstado({ estado: 'aceptado', entrega: 'recoger', revision: 'espera_cliente', ...extra }, quien);
  assert.equal(e({}, 'cliente').label, 'Revisa los cambios');
  assert.equal(e({}, 'comerciante').label, 'Esperando al cliente');
  assert.equal(e({}, undefined).label, 'Cambios por aprobar');
  assert.equal(e({ revision: 'ninguna' }, 'cliente').label, 'Apartado');
  assert.equal(e({ estado: 'cancelado' }, 'cliente').label, 'Cancelado', 'un pedido terminado no «espera» nada');
  assert.equal(P.etiquetaEstado({ estado: 'pendiente', entrega: 'recoger' }).label, 'Esperando respuesta');
});

test('quién puede hacer qué mientras tanto', () => {
  assert.equal(P.esperaAlCliente({ estado: 'aceptado', revision: 'espera_cliente' }), true);
  assert.equal(P.esperaAlCliente({ estado: 'listo', revision: 'espera_cliente' }), false);
  assert.equal(P.sePuedeRevisar({ estado: 'pendiente', revision: 'ninguna', revisiones: 0 }), true);
  assert.equal(P.sePuedeRevisar({ estado: 'aceptado', revision: 'ninguna', revisiones: 2 }), true);
  assert.equal(P.sePuedeRevisar({ estado: 'aceptado', revision: 'ninguna', revisiones: 3 }), false, 'máximo 3 revisiones');
  assert.equal(P.sePuedeRevisar({ estado: 'aceptado', revision: 'espera_cliente', revisiones: 1 }), false);
  assert.equal(P.sePuedeRevisar({ estado: 'listo', revision: 'ninguna', revisiones: 0 }), false);
});

/* ───────── avisos ───────── */

test('los avisos dentro de la app para cada cambio', () => {
  const antes = pedido({ estado: 'aceptado' });
  const esperando = pedido({ estado: 'aceptado', revision: 'espera_cliente', revisiones: 1 });
  assert.match(P.avisoDeCambio(antes, esperando, 'cliente'), /cambió productos de tu pedido/);
  assert.equal(P.avisoDeCambio(antes, esperando, 'comerciante'), null, 'quien mandó los cambios ya lo sabe');

  const ajustado = pedido({ estado: 'aceptado', cambios: [{ tipo: 'sin_existencia', nombre: 'A', unidad: 'kg', antes: 1 }], total: 144 });
  assert.match(P.avisoDeCambio(antes, ajustado, 'cliente'), /ajustó tu pedido \(total \$144\)/);

  const acepto = pedido({ estado: 'aceptado', revision: 'ninguna', revisiones: 1, cambios: [{ tipo: 'sin_existencia', nombre: 'A', unidad: 'kg', antes: 1 }] });
  assert.match(P.avisoDeCambio(esperando, acepto, 'comerciante'), /respondió a los cambios/);

  const venció = pedido({ estado: 'cancelado', revision: 'ninguna', motivo: 'No alcanzaste a responder los cambios del negocio a tiempo.' });
  assert.match(P.avisoDeCambio(esperando, venció, 'comerciante'), /no alcanzó a responder/);
  assert.match(P.avisoDeCambio(esperando, venció, 'cliente'), /no alcanzaste a responder/);

  const faltoAlgo = pedido({ estado: 'cancelado', motivo: 'Faltó algo del pedido y pediste cancelar todo.' });
  assert.match(P.avisoDeCambio(antes, faltoAlgo, 'cliente'), /como pediste/);
  const clienteCancelo = pedido({ estado: 'cancelado', revision: 'ninguna', motivo: 'Lo canceló el cliente al ver los cambios.' });
  assert.match(P.avisoDeCambio(esperando, clienteCancelo, 'comerciante'), /canceló su pedido al ver los cambios/);
  // lo de antes sigue igual
  assert.match(P.avisoDeCambio(pedido(), pedido({ estado: 'aceptado' }), 'cliente'), /aceptó tu pedido/);
});

/* ───────── columnas nuevas ───────── */

const filaPedido = (extra = {}) => ({
  id: 'p1', codigo: 'P-1', negocio_id: 'n1', cliente_id: 'c1', cliente_nombre: 'Ana', cliente_telefono: null, estado: 'aceptado', motivo: null,
  entrega: 'recoger', direccion: null, pago: 'en_persona', pago_estado: 'por_pagar', referencia_pago: null, nota: null, items: 2,
  subtotal: '90.00', descuento_pct: 10, descuento: '9.00', total: '81.00', beneficio: null, vence_en: null,
  creado: '2026-12-12T10:00:00Z', actualizado: '2026-12-12T10:05:00Z', ...extra,
});

test('una base de datos sin las columnas nuevas se lee con valores seguros', () => {
  const p = N.pedidoDeFila(filaPedido());
  assert.equal(p.siFalta, 'avisame');
  assert.equal(p.revision, 'ninguna');
  assert.equal(p.revisiones, 0);
  assert.equal(p.totalAntes, undefined);
  assert.deepEqual(p.cambios, []);
});

test('las columnas nuevas del pedido se leen bien', () => {
  const p = N.pedidoDeFila(
    filaPedido({
      si_falta: 'quitar',
      revision: 'espera_cliente',
      revisiones: 2,
      total_antes: '234.00',
      cambios: [
        { tipo: 'parcial', nombre: 'B', unidad: 'kg', antes: '2.00', despues: '1.00' },
        { tipo: 'cambio', nombre: 'C', unidad: 'kg', antes: 1, por_nombre: 'D', por_unidad: 'kg', por_cantidad: 1, por_precio: '40.00' },
        { tipo: 'regalo', nombre: 'raro' },
        'basura',
        { tipo: 'sin_existencia' },
      ],
    }),
  );
  assert.equal(p.siFalta, 'quitar');
  assert.equal(p.revision, 'espera_cliente');
  assert.equal(p.revisiones, 2);
  assert.equal(p.totalAntes, 234);
  assert.equal(p.cambios.length, 2, 'lo que no se entiende se ignora');
  assert.deepEqual(p.cambios[0], { tipo: 'parcial', nombre: 'B', unidad: 'kg', antes: 2, despues: 1, porNombre: undefined, porUnidad: undefined, porCantidad: undefined, porPrecio: undefined });
  assert.equal(p.cambios[1].porPrecio, 40);
  assert.equal(N.siFaltaDe('cualquier cosa'), 'avisame');
  assert.equal(N.siFaltaDe('cancelar'), 'cancelar');
});

test('la propuesta del negocio se lee de la línea (y una incompleta se ignora)', () => {
  const base = { id: 'l1', pedido_id: 'p1', producto_id: 'x', nombre: 'C', unidad: 'kg', precio: '60.00', cantidad: '1.00', importe: '60.00' };
  assert.equal(N.lineaDeFila(base).propuesta, undefined);
  assert.deepEqual(N.lineaDeFila({ ...base, propuesta: 'sin_existencia' }).propuesta, { tipo: 'sin_existencia' });
  assert.deepEqual(N.lineaDeFila({ ...base, propuesta: 'parcial', propuesta_cantidad: '0.50' }).propuesta, { tipo: 'parcial', cantidad: 0.5 });
  assert.deepEqual(
    N.lineaDeFila({ ...base, propuesta: 'cambio', propuesta_cantidad: '1.00', propuesta_producto_id: 'pd', propuesta_nombre: 'D', propuesta_unidad: 'kg', propuesta_precio: '40.00' }).propuesta,
    { tipo: 'cambio', cantidad: 1, productoId: 'pd', nombre: 'D', unidad: 'kg', precio: 40 },
  );
  assert.equal(N.lineaDeFila({ ...base, propuesta: 'cambio', propuesta_cantidad: '1.00' }).propuesta, undefined);
  assert.equal(N.lineaDeFila({ ...base, propuesta: 'parcial' }).propuesta, undefined);
  // y la decisión que sale de una propuesta guardada
  assert.deepEqual(P.decisionDePropuesta(undefined), { tipo: 'hay' });
  assert.deepEqual(P.decisionDePropuesta({ tipo: 'parcial', cantidad: 0.5 }), { tipo: 'parcial', cantidad: 0.5 });
});

/* ───────── la app y la base de datos hablan igual ───────── */

test('la app llama a las funciones de la base de datos con los nombres correctos', () => {
  for (const [funcion, params] of [
    ['pedido_proponer_cambios', ['p_pedido', 'p_cambios', 'p_marcar_agotado']],
    ['pedido_responder_cambios', ['p_pedido', 'p_decision']],
  ]) {
    assert.ok(STORE.includes(`rpc('${funcion}'`), `la app no llama a ${funcion}`);
    const firma = SQL.match(new RegExp(`function public\\.${funcion}\\(([^)]*)\\)`))?.[1] ?? '';
    for (const p of params) {
      assert.ok(firma.includes(p), `${funcion} no tiene el parámetro ${p}`);
      assert.ok(STORE.includes(`${p}:`), `la app no manda ${p}`);
    }
  }
  assert.ok(/p_si_falta text default 'avisame'/.test(SQL), 'p_si_falta debe tener valor por omisión (las apps viejas no lo mandan)');
  assert.ok(STORE.includes('p_si_falta: d.siFalta'), 'crearPedido debe mandar p_si_falta');
  assert.ok(/crearPedido\(\{[^}]*siFalta/.test(CARRITO), 'el carrito debe mandar lo que eligió el cliente');
});

test('las opciones y las decisiones son las mismas en la app y en la base de datos', () => {
  const lista = (t) => [...t.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const enTabla = lista(SQL.match(/pedidos_si_falta_valido[\s\S]*?check \(si_falta in \(([^)]*)\)\)/)?.[1] ?? '');
  assert.deepEqual(P.OPCIONES_SI_FALTA.map((o) => o.id).sort(), [...enTabla].sort());
  assert.equal(P.OPCIONES_SI_FALTA[0].id, 'avisame', '«Avísame» es la opción por omisión, como en la base de datos');
  const decisiones = lista(SQL.match(/p_decision not in \(([^)]*)\)/)?.[1] ?? '');
  const enApp = lista(STORE.match(/export type DecisionCambios =([^;]*);/)?.[1] ?? '');
  assert.deepEqual([...enApp].sort(), [...decisiones].sort());
  const tipos = lista(SQL.match(/v_tipo not in \(([^)]*)\)/)?.[1] ?? '');
  assert.deepEqual([...tipos].sort(), ['cambio', 'parcial', 'sin_existencia']);
});

test('los topes de la app son los de la base de datos', () => {
  assert.equal(P.MAX_REVISIONES, 3);
  assert.ok(SQL.includes('revisiones between 0 and 3') && SQL.includes('v_o.revisiones >= 3'));
  assert.equal(P.MINUTOS_PARA_DECIDIR, 30);
  assert.ok(SQL.includes("now() + interval '30 minutes'"));
});

test('la base de datos cuida lo importante', () => {
  // las funciones internas no las puede llamar nadie desde afuera; las públicas, solo quien inició sesión
  assert.match(SQL, /revoke all on function[\s\S]*?_aplicar_cambios[\s\S]*?from public, anon, authenticated;/);
  assert.match(SQL, /grant execute on function public\.pedido_proponer_cambios\(uuid, jsonb, boolean\) to authenticated;/);
  assert.match(SQL, /grant execute on function public\.pedido_responder_cambios\(uuid, text\) to authenticated;/);
  assert.match(SQL, /grant execute on function public\.crear_pedido\(text, jsonb, text, text, text, text, text\) to authenticated;/);
  assert.ok(!/to anon/i.test(SQL), 'nada de esto es para quien no ha iniciado sesión');
  // mientras el cliente decide, el pedido no avanza ni cambia de pago
  assert.ok(SQL.includes('Primero tiene que responder el cliente') && SQL.includes('create trigger mercaboot_guarda_revision before update on public.pedidos'));
  // si el cliente no responde, el pedido se CANCELA (no «vence»: «vencido» sí cuenta como ausencia)
  const corte = SQL.indexOf('create or replace function public.vencer_pedidos');
  const bloque = SQL.slice(corte, SQL.indexOf('-- ───', corte + 10));
  const primerCiclo = bloque.slice(0, bloque.indexOf('for r in', bloque.indexOf('for r in') + 10));
  assert.ok(primerCiclo.includes("estado = 'cancelado'") && !primerCiclo.includes("estado = 'vencido'"));
  assert.ok(bloque.includes("o.revision = 'ninguna'"), 'el vencimiento de siempre no toca los pedidos que esperan al cliente');
  // un cambio nunca deja un link de pago viejo ni sale más caro que lo ya pagado
  assert.ok(SQL.includes('delete from public.pedido_links where pedido_id = p_pedido'));
  assert.ok(SQL.includes("v_o.pago_estado <> 'por_pagar' and v_total > v_o.total"));
  // solo el dueño del negocio propone y solo el cliente del pedido responde
  assert.ok(SQL.includes('v_neg.dueno_id is distinct from v_uid') && SQL.includes('v_o.cliente_id <> v_uid'));
});

test('el SQL único de la versión 2 trae esta parte', () => {
  assert.ok(SQL_TODO.includes('create or replace function public.pedido_proponer_cambios'), 'falta en actualizacion-v2-todo.sql: corre node scripts/armar-sql-v2.cjs');
  assert.ok(SQL_TODO.includes('create or replace function public.pedido_responder_cambios'));
  // Es la parte 10 (las que se agreguen después, como los borradores, van a continuación)
  assert.ok(/Parte 10 de \d+ · Pedido por producto/.test(SQL_TODO));
});

test('las pantallas usan lo nuevo', () => {
  assert.ok(PANTALLA.includes('<RevisionNegocio') && PANTALLA.includes('<CambiosDelCliente') && PANTALLA.includes('<HistorialCambios'));
  assert.ok(PANTALLA.includes('lineasDe(id, versionDelPedido)'), 'las líneas se vuelven a leer cuando el pedido cambia');
  assert.ok(/lineasGuardadas\.current\.get\(pedidoId\)[\s\S]{0,200}guardadas\.v === version/.test(STORE), 'las líneas guardadas valen solo mientras el pedido no cambie');
  assert.ok(CARRITO.includes('OPCIONES_SI_FALTA') && CARRITO.includes('TEXTO_APARTADO_HASTA_CONFIRMAR'));
  assert.equal(P.TEXTO_APARTADO_HASTA_CONFIRMAR, 'Tu pedido queda apartado hasta que el negocio confirme que sí tiene todo.');
});

test('el comerciante nunca modifica el juego de Boti con esto (alcance)', () => {
  const juego = leer('src/lib/juegoBoti.ts');
  assert.ok(!/siFalta|proponerCambios|pedido_proponer/.test(juego));
});
