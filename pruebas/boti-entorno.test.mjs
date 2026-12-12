/**
 * Pruebas de lo que Boti nota a su alrededor (src/lib/botiEntorno.ts): la hora, la pantalla, el carrito, los pedidos, los mensajes,
 * la señal y lo que recomienda. Se corren con:  npm test   (Node 22.18 o más nuevo).
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';

register('./ayuda/extension-ts.mjs', import.meta.url);
const E = await import('../src/lib/botiEntorno.ts');
const { CONSEJOS, FRASES_EMOCION, SIN_COMPANIA } = await import('../src/data/botiConsejos.ts');

const leer = (r) => readFileSync(new URL('../' + r, import.meta.url), 'utf8');
const hora = (h, m = 0) => h * 60 + m;

const base = {
  rol: 'cliente',
  clave: 'cliente',
  minutos: hora(10),
  tiendasAbiertas: 0,
  tieneUbicacion: true,
  carritoCuantos: 0,
  pedidosNuevos: 0,
  productosTotal: 5,
  sinPrecio: 0,
  sinDescripcion: 0,
  chatsSinLeer: 0,
};
const ctx = (extra) => ({ ...base, ...extra });
const ids = (c) => E.sugerenciasPara(c).map((s) => s.id);

test('la hora del día: madrugada, mañana, mediodía, tarde y noche (hora de Oaxaca)', () => {
  assert.equal(E.momentoDelDia(hora(0)), 'madrugada');
  assert.equal(E.momentoDelDia(hora(4, 59)), 'madrugada');
  assert.equal(E.momentoDelDia(hora(5)), 'manana');
  assert.equal(E.momentoDelDia(hora(10, 59)), 'manana');
  assert.equal(E.momentoDelDia(hora(11)), 'mediodia');
  assert.equal(E.momentoDelDia(hora(14, 59)), 'mediodia');
  assert.equal(E.momentoDelDia(hora(15)), 'tarde');
  assert.equal(E.momentoDelDia(hora(18, 59)), 'tarde');
  assert.equal(E.momentoDelDia(hora(19)), 'noche');
  assert.equal(E.momentoDelDia(hora(21, 59)), 'noche');
  assert.equal(E.momentoDelDia(hora(22)), 'madrugada');
  assert.equal(E.momentoDelDia(hora(23, 59)), 'madrugada');
  assert.equal(E.momentoDelDia(-60), 'madrugada', 'un valor raro no rompe nada');
});

test('cada pantalla con reacción de llegada trae una emoción de Boti que existe y un sonido que existe', () => {
  const emociones = ['alegre', 'brinco', 'enojado', 'triste', 'bostezo', 'sorpresa', 'enamorado', 'celebra', 'baila', 'gira', 'guino', 'estrellas', 'timido', 'antojo', 'ups'];
  const tipoBoti = leer('src/lib/boti.tsx');
  for (const [clave, r] of Object.entries(E.ENTRADAS)) {
    assert.ok(emociones.includes(r.emocion), `${clave}: ${r.emocion}`);
    if (r.sonido) {
      assert.ok(existsSync(`assets/sonidos/${r.sonido}.wav`), `${clave}: ${r.sonido}`);
      assert.ok(tipoBoti.includes(`| '${r.sonido}'`), `${clave}: ${r.sonido} no está en el tipo`);
    }
    assert.ok(CONSEJOS[clave], `${clave} es una pantalla que Boti conoce`);
  }
  assert.equal(E.reaccionDeEntrada('no-existe'), null);
  assert.ok(!E.ENTRADAS.juego, 'en el juego Boti no reacciona de más');
});

test('las 5 emociones nuevas existen en el dibujo de Boti, con su sonido, su cara y su frase', () => {
  const boti = leer('src/ui/Boti.tsx');
  for (const e of ['guino', 'estrellas', 'timido', 'antojo', 'ups']) {
    assert.ok(boti.includes(`| '${e}'`), `${e} en el tipo`);
    assert.ok(new RegExp(`${e}: \\{ ms: \\d+`).test(boti), `${e} en EMO`);
    assert.ok(new RegExp(`${e}: '[a-z0-9]+',`).test(boti), `${e} tiene su sonido`);
    assert.ok(boti.includes(`case '${e}':`), `${e} tiene cara o movimiento`);
    assert.ok(FRASES_EMOCION[e]?.length, `${e} tiene frase`);
  }
});

test('un aviso con mala noticia hace «ups»; uno con buena noticia, una campanita; los demás, nada', () => {
  assert.deepEqual(E.reaccionDeAviso('No pudimos encontrar tu ubicación. Revisa que el permiso esté activado.'), { emocion: 'ups', sonido: 'ups' });
  assert.equal(E.reaccionDeAviso('Sin conexión')?.emocion, 'ups');
  assert.equal(E.reaccionDeAviso('«Tortillas» ya no está disponible y lo quitamos de tu carrito.')?.emocion, 'ups');
  assert.deepEqual(E.reaccionDeAviso('Listo: tu ubicación está actualizada.'), { emocion: 'alegre', sonido: 'campanita' });
  assert.equal(E.reaccionDeAviso('¡Listo! Guardado')?.sonido, 'campanita');
  assert.equal(E.reaccionDeAviso('Copiado'), null);
  assert.equal(E.reaccionDeAviso(''), null);
  assert.equal(E.reaccionDeAviso(null), null);
});

test('carrito: solo cuenta cuando se agrega algo (no al cargar ni al quitar)', () => {
  assert.equal(E.totalDelCarrito([{ cantidad: 2 }, { cantidad: 1.5 }]), 3.5);
  assert.equal(E.totalDelCarrito(undefined), 0);
  assert.equal(E.totalDelCarrito([{ cantidad: NaN }, { cantidad: -3 }]), 0);
  assert.equal(E.seAgregoAlCarrito(null, 3), false, 'todavía no se sabía cómo estaba');
  assert.equal(E.seAgregoAlCarrito(2, 3), true);
  assert.equal(E.seAgregoAlCarrito(3, 3), false);
  assert.equal(E.seAgregoAlCarrito(3, 1), false);
});

test('pedidos: Boti nota lo importante (nuevo para quien vende; aceptado, listo o cancelado para quien compra) y solo lo más importante', () => {
  const foto = E.fotoDePedidos([{ id: 'a', estado: 'pendiente' }, { id: 'b', estado: 'aceptado' }]);
  assert.deepEqual(E.eventosDePedidos(null, [{ id: 'a', estado: 'listo' }], 'cliente'), [], 'sin foto previa no pasa nada');
  assert.deepEqual(E.eventosDePedidos(foto, [{ id: 'a', estado: 'aceptado' }, { id: 'b', estado: 'aceptado' }], 'cliente'), ['aceptado']);
  assert.deepEqual(E.eventosDePedidos(foto, [{ id: 'a', estado: 'pendiente' }, { id: 'b', estado: 'listo' }], 'cliente'), ['listo']);
  assert.deepEqual(E.eventosDePedidos(foto, [{ id: 'a', estado: 'vencido' }, { id: 'b', estado: 'no_se_presento' }], 'cliente'), ['cancelado']);
  assert.deepEqual(E.eventosDePedidos(foto, [{ id: 'a', estado: 'pendiente' }, { id: 'b', estado: 'completado' }], 'cliente'), ['completado']);
  assert.deepEqual(E.eventosDePedidos(foto, [{ id: 'a', estado: 'pendiente' }, { id: 'b', estado: 'aceptado' }, { id: 'c', estado: 'pendiente' }], 'comerciante'), ['nuevo']);
  assert.deepEqual(E.eventosDePedidos(foto, [{ id: 'a', estado: 'pendiente' }, { id: 'b', estado: 'aceptado' }, { id: 'c', estado: 'pendiente' }], 'cliente'), [], 'un pedido que aparece no sorprende al cliente');
  assert.deepEqual(E.eventosDePedidos(foto, [{ id: 'a', estado: 'cancelado' }, { id: 'b', estado: 'listo' }, { id: 'c', estado: 'pendiente' }], 'comerciante'), ['nuevo', 'listo', 'cancelado'], 'de más a menos importante');
  for (const t of ['nuevo', 'aceptado', 'listo', 'completado', 'cancelado']) {
    assert.ok(E.REACCION_DE_PEDIDO[t].emocion && existsSync(`assets/sonidos/${E.REACCION_DE_PEDIDO[t].sonido}.wav`), t);
  }
});

test('mensajes: suena cuando llega uno de otra persona, no cuando lo escribo yo ni al cargar', () => {
  const foto = E.fotoDeChats([{ id: 'x', ultimoEn: 100 }, { id: 'y' }]);
  assert.equal(E.llegoMensaje(null, [{ id: 'x', ultimoEn: 500, ultimoAutor: 'otro' }], 'yo'), false);
  assert.equal(E.llegoMensaje(foto, [{ id: 'x', ultimoEn: 100, ultimoAutor: 'otro' }], 'yo'), false, 'nada nuevo');
  assert.equal(E.llegoMensaje(foto, [{ id: 'x', ultimoEn: 200, ultimoAutor: 'yo' }], 'yo'), false, 'lo escribí yo');
  assert.equal(E.llegoMensaje(foto, [{ id: 'x', ultimoEn: 200, ultimoAutor: 'otro' }], 'yo'), true);
  assert.equal(E.llegoMensaje(foto, [{ id: 'nueva', ultimoEn: 50, ultimoAutor: 'otro' }], 'yo'), true, 'una conversación nueva con mensaje');
  assert.equal(E.llegoMensaje(foto, [{ id: 'x', ultimoEn: 200 }], 'yo'), false, 'sin autor no se sabe de quién es');
});

test('señal: se fue, volvió, o nada (mientras conecta al abrir la app no cuenta)', () => {
  assert.equal(E.cambioDeRed(null, 'sin-internet'), null);
  assert.equal(E.cambioDeRed('en-vivo', 'sin-internet'), 'se-fue');
  assert.equal(E.cambioDeRed('sin-vivo', 'sin-internet'), 'se-fue');
  assert.equal(E.cambioDeRed('sin-internet', 'en-vivo'), 'volvio');
  assert.equal(E.cambioDeRed('sin-internet', 'sin-vivo'), 'volvio');
  assert.equal(E.cambioDeRed('sin-internet', 'conectando'), null);
  assert.equal(E.cambioDeRed('en-vivo', 'sin-vivo'), null);
  assert.equal(E.cambioDeRed('en-vivo', 'en-vivo'), null);
});

/* ───────── recomendaciones ───────── */

test('cliente en el inicio con tiendas abiertas: saluda según la hora y recomienda buscar', () => {
  const c = ctx({ tiendasAbiertas: 3, minutos: hora(13) });
  const lista = E.sugerenciasPara(c);
  assert.ok(lista.some((s) => s.id === 'saludo:mediodia'));
  const abiertas = lista.find((s) => s.id === 'abiertas:mediodia');
  assert.match(abiertas.texto, /3 tiendas abiertas/);
  assert.equal(abiertas.accion.ruta, '/cliente/buscar');
  assert.match(E.sugerenciasPara(ctx({ tiendasAbiertas: 1 })).find((s) => s.id.startsWith('abiertas')).texto, /1 tienda abierta/);
  assert.ok(!ids(ctx({ tiendasAbiertas: 0 })).some((i) => i.startsWith('abiertas')), 'si no hay ninguna abierta no lo dice');
  assert.ok(!ids(ctx({ tiendasAbiertas: 3, clave: 'cliente/perfil' })).some((i) => i.startsWith('abiertas')), 'solo en el inicio');
});

test('cliente: lo más importante va primero (pedido listo > carrito > mensajes > ubicación > tiendas > saludo)', () => {
  const c = ctx({ tiendasAbiertas: 4, tieneUbicacion: false, carritoCuantos: 2, carritoNegocio: 'Pollería Lupita', chatsSinLeer: 1, pedidoListo: { id: 'p1', negocio: 'Tortillería Mary' } });
  assert.deepEqual(ids(c).map((i) => i.split(':')[0]), ['pedido-listo', 'carrito-pendiente', 'chats-sin-leer', 'ubicacion', 'abiertas', 'saludo']);
  const [primera, segunda] = E.sugerenciasPara(c);
  assert.match(primera.texto, /Tortillería Mary/);
  assert.equal(primera.accion.ruta, '/pedido/p1');
  assert.match(segunda.texto, /Pollería Lupita/);
  assert.match(segunda.texto, /2 productos/);
  assert.match(E.sugerenciasPara(ctx({ carritoCuantos: 1 })).find((s) => s.id === 'carrito-pendiente').texto, /1 producto\./);
});

test('cliente: no recomienda lo que ya está viendo', () => {
  const c = { carritoCuantos: 2, chatsSinLeer: 3, pedidoListo: { id: 'p', negocio: 'X' } };
  assert.ok(!ids(ctx({ ...c, clave: 'carrito' })).includes('carrito-pendiente'));
  assert.ok(!ids(ctx({ ...c, clave: 'negocio' })).includes('carrito-pendiente'));
  assert.ok(!ids(ctx({ ...c, clave: 'cliente/chats' })).includes('chats-sin-leer'));
  assert.ok(!ids(ctx({ ...c, clave: 'cliente/pedidos' })).some((i) => i.startsWith('pedido-listo')));
  assert.ok(!ids(ctx({ ...c, clave: 'pedido' })).some((i) => i.startsWith('pedido-listo')));
  assert.ok(!ids(ctx({ tieneUbicacion: false, clave: 'cliente/favoritos' })).includes('ubicacion'));
});

test('comerciante: pedidos nuevos y chats primero; negocio cerrado en horario de trabajo; productos sin precio o sin descripción', () => {
  const c = ctx({ rol: 'comerciante', clave: 'comerciante', miNegocioAbierto: false, miNegocioAuto: false, minutos: hora(10), pedidosNuevos: 2, chatsSinLeer: 1, productosTotal: 2, sinPrecio: 2, sinDescripcion: 2 });
  const lista = E.sugerenciasPara(c);
  assert.deepEqual(lista.slice(0, 3).map((s) => s.id), ['pedidos-nuevos', 'abrir-negocio', 'chats-sin-leer']);
  assert.match(lista[0].texto, /2 pedidos nuevos esperando respuesta/);
  assert.equal(lista[0].accion.ruta, '/comerciante/pedidos');
  assert.equal(lista.find((s) => s.id === 'abrir-negocio').accion, undefined, 'ya está en la pantalla donde lo abre');
  assert.ok(ids({ ...c, clave: 'comerciante/productos' }).includes('sin-descripcion'));
  assert.ok(!ids(c).includes('sin-descripcion'), 'la descripción solo se recomienda en Productos');
  assert.match(E.sugerenciasPara(ctx({ rol: 'comerciante', clave: 'comerciante', miNegocioAbierto: true, sinPrecio: 1 })).find((s) => s.id === 'sin-precio').texto, /1 producto no tiene precio/);
});

test('comerciante: no pide abrir el negocio de noche, si se abre solo con su horario, ni si ya está abierto', () => {
  const b = { rol: 'comerciante', clave: 'comerciante', miNegocioAbierto: false, miNegocioAuto: false };
  assert.ok(ids(ctx({ ...b, minutos: hora(9) })).includes('abrir-negocio'));
  assert.ok(!ids(ctx({ ...b, minutos: hora(7, 59) })).includes('abrir-negocio'));
  assert.ok(!ids(ctx({ ...b, minutos: hora(20) })).includes('abrir-negocio'));
  assert.ok(!ids(ctx({ ...b, minutos: hora(10), miNegocioAuto: true })).includes('abrir-negocio'));
  assert.ok(!ids(ctx({ ...b, minutos: hora(10), miNegocioAbierto: true })).includes('abrir-negocio'));
  assert.ok(!ids(ctx({ ...b, minutos: hora(10), miNegocioAbierto: undefined })).includes('abrir-negocio'), 'sin negocio todavía');
  assert.ok(ids(ctx({ ...b, miNegocioAbierto: true, productosTotal: 1 })).includes('pocos-productos'));
  assert.ok(!ids(ctx({ ...b, miNegocioAbierto: true, productosTotal: 3 })).includes('pocos-productos'));
});

test('los saludos: uno por cada parte del día, distinto para quien vende y quien compra, y de madrugada Boti pide descansar', () => {
  for (const m of ['manana', 'mediodia', 'tarde', 'noche', 'madrugada']) {
    const a = E.saludoDelMomento(m, 'cliente');
    const b = E.saludoDelMomento(m, 'comerciante');
    assert.ok(a.texto.length > 10 && existsSync(`assets/sonidos/${a.sonido}.wav`), m);
    if (m !== 'madrugada') assert.notEqual(a.texto, b.texto, m);
  }
  assert.equal(E.saludoDelMomento('madrugada', 'cliente').emocion, 'bostezo');
  assert.equal(E.saludoDelMomento('madrugada', 'comerciante').pose, 'dormido');
  assert.equal(E.saludoDelMomento('manana', 'comerciante', true).accion?.ruta, '/comerciante', 'con el negocio cerrado, lo invita a abrir');
  assert.equal(E.saludoDelMomento('manana', 'comerciante', false).accion, undefined);
  assert.equal(E.saludoDelMomento('mediodia', 'cliente').emocion, 'antojo');
});

test('elegirSugerencia: dice cada cosa una vez, la repite solo si se pidió y pasó el tiempo, y siempre la más importante', () => {
  const lista = [
    { id: 'a', texto: 'A', emocion: 'alegre', prioridad: 90, repetirMs: 1000 },
    { id: 'b', texto: 'B', emocion: 'alegre', prioridad: 50 },
  ];
  assert.equal(E.elegirSugerencia(lista, {}, 0).id, 'a');
  assert.equal(E.elegirSugerencia(lista, { a: 0 }, 500).id, 'b', 'a todavía no se puede repetir');
  assert.equal(E.elegirSugerencia(lista, { a: 0 }, 1000).id, 'a', 'ya pasó el tiempo');
  assert.equal(E.elegirSugerencia(lista, { a: 0, b: 0 }, 500), null, 'b nunca se repite');
  assert.equal(E.elegirSugerencia([], {}, 0), null);
});

test('no cansa a la persona: esperas entre globos y reacciones, y la misma pantalla no repite su reacción enseguida', () => {
  assert.ok(E.ESPERAS.alAbrirMs >= 10_000, 'no se encima con la presentación de Boti');
  assert.ok(E.ESPERAS.entreGlobosMs >= 60_000);
  const t = 1_000_000;
  assert.equal(E.puedeReaccionarAlLlegar('cliente/buscar', t, 0, {}), true);
  assert.equal(E.puedeReaccionarAlLlegar('cliente/buscar', t, t - 5_000, {}), false, 'muy pronto después de otra');
  assert.equal(E.puedeReaccionarAlLlegar('cliente/buscar', t, 0, { 'cliente/buscar': t - 60_000 }), false, 'la misma pantalla hace poco');
  assert.equal(E.puedeReaccionarAlLlegar('cliente/buscar', t, 0, { 'cliente/buscar': t - 10 * 60_000 }), true);
  assert.equal(E.puedeReaccionarAlLlegar('pantalla-sin-reaccion', t, 0, {}), false);
});

test('Boti entorno está montado en la app, respeta los interruptores y no se pone encima del juego ni de los chats', () => {
  const layout = leer('src/app/_layout.tsx');
  assert.match(layout, /<BotiEntorno \/>/);
  const comp = leer('src/ui/BotiEntorno.tsx');
  assert.match(comp, /aj\.consejos/, 'las recomendaciones dependen del interruptor «Consejos»');
  assert.match(comp, /aj\.compania/);
  assert.match(comp, /SIN_COMPANIA\.has/);
  assert.ok(SIN_COMPANIA.has('juego') && SIN_COMPANIA.has('chat-cliente') && SIN_COMPANIA.has('chat-negocio'));
  const ajustes = leer('src/ui/BotiAjustes.tsx');
  assert.match(ajustes, /Consejos y recomendaciones/);
  assert.match(ajustes, /cambiar\(\{ consejos: v \}\)/);
});
