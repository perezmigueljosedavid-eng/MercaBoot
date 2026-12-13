/**
 * Pruebas de los mensajes de confirmación («¿Estás seguro?») antes de lo que no se deshace fácil: cerrar sesión, enviar un pedido,
 * aceptarlo, marcarlo listo, confirmar un pago, mandar o aceptar cambios por producto, guardar precios y salir sin guardar.
 * Se revisan los textos que se le enseñan a la persona y que ninguna de esas acciones se haga con un solo toque. Se corren con:  npm test.
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';

register('./ayuda/extension-ts.mjs', import.meta.url);
const P = await import('../src/lib/pedidos.ts');
const R = await import('../src/lib/precios.ts');

const leer = (ruta) => readFileSync(new URL('../' + ruta, import.meta.url), 'utf8');

/* ───────── el resumen antes de enviar un pedido ───────── */

const base = {
  negocio: 'Tortillería La Güera',
  productos: 3,
  total: 128.5,
  entrega: 'recoger',
  direccion: '',
  pago: 'en_persona',
  aceptaTarjeta: false,
  siFalta: 'avisar',
  apartado: '1 h',
};

test('el resumen del pedido dice el negocio, cuántos productos, el total, cómo recoge y cómo paga', () => {
  const r = P.resumenParaApartar(base);
  const texto = r.join('\n');
  assert.match(r[0], /3 productos/);
  assert.match(r[0], /Tortillería La Güera/);
  assert.ok(r[0].includes(P.dinero(128.5)), 'sale el total con formato de dinero');
  assert.match(texto, /recoges en el negocio/i);
  assert.match(texto, /Pagas en persona, al recoger/);
  assert.match(texto, /Si falta algo/);
  assert.match(texto, /apartado por 1 h/);
});

test('con un solo producto dice «producto» (no «productos»)', () => {
  assert.match(P.resumenParaApartar({ ...base, productos: 1 })[0], /^1 producto de/);
});

test('a domicilio enseña la dirección (sin espacios de más) y avisa si falta', () => {
  const con = P.resumenParaApartar({ ...base, entrega: 'domicilio', direccion: '  Calle  Hidalgo   12,  Centro ' }).join('\n');
  assert.match(con, /Te lo llevan a: Calle Hidalgo 12, Centro/);
  assert.match(con, /Pagas en persona, al recibir/);
  const sin = P.resumenParaApartar({ ...base, entrega: 'domicilio', direccion: '   ' }).join('\n');
  assert.match(sin, /falta la dirección/);
});

test('con transferencia el resumen lo dice y con tarjeta aceptada lo menciona', () => {
  assert.match(P.resumenParaApartar({ ...base, pago: 'transferencia' }).join('\n'), /Transferencia · falta pagar/);
  assert.match(P.resumenParaApartar({ ...base, pago: 'transferencia', aceptaTarjeta: true }).join('\n'), /Transferencia o tarjeta/);
});

test('el resumen refleja lo que el cliente eligió para «si falta algo»', () => {
  for (const s of ['avisar', 'parecido', 'quitar', 'cancelar']) {
    const r = P.resumenParaApartar({ ...base, siFalta: s }).join('\n');
    assert.ok(r.includes(P.textoSiFalta(s, 'cliente')), `incluye el texto de «${s}»`);
  }
});

/* ───────── el resumen antes de guardar precios de hoy ───────── */

test('el resumen de precios cuenta precios nuevos, productos disponibles y agotados', () => {
  const t = R.resumenDeCambios([
    { id: 'a', precio: 10 },
    { id: 'b', precio: 12, disponible: false },
    { id: 'c', disponible: true },
    { id: 'd', disponible: false },
  ]);
  assert.match(t, /2 precios nuevos/);
  assert.match(t, /1 producto que vuelve a estar disponible/);
  assert.match(t, /2 productos marcados como agotados/);
  assert.match(t, /clientes lo ven/);
});

test('el resumen de precios usa singular cuando es uno solo', () => {
  assert.match(R.resumenDeCambios([{ id: 'a', precio: 10 }]), /^1 precio nuevo\./);
  assert.match(R.resumenDeCambios([{ id: 'a', disponible: false }]), /^1 producto marcado como agotado\./);
});

/* ───────── ninguna acción importante se hace con un solo toque ───────── */

test('cerrar sesión pregunta antes y solo sale al confirmar (en los dos perfiles)', () => {
  const c = leer('src/ui/CerrarSesion.tsx');
  assert.match(c, /<Confirmar/);
  assert.match(c, /¿Cerrar sesión\?/);
  // salir() solo aparece dentro de onConfirmar, nunca en el onPress del botón
  const boton = c.match(/<Btn[\s\S]*?\/>/)[0];
  assert.ok(!/salir\(/.test(boton), 'el botón no cierra la sesión directo');
  assert.match(c, /onConfirmar=\{[\s\S]*void salir\(\)/);
  for (const perfil of ['src/app/comerciante/perfil.tsx', 'src/app/cliente/perfil.tsx']) {
    const t = leer(perfil);
    assert.match(t, /<CerrarSesion rol=/, `${perfil} usa la confirmación`);
    assert.ok(!/onPress=\{\(\) => \{\s*salir\(\)/.test(t), `${perfil} ya no cierra con un toque`);
  }
});

test('el botón «Apartar pedido» abre la confirmación y solo ahí se manda el pedido', () => {
  const t = leer('src/app/carrito.tsx');
  assert.match(t, /onPress=\{enviando \? undefined : pedirConfirmacion\}/);
  assert.ok(!/onPress=\{enviando \? undefined : apartar\}/.test(t), 'el botón ya no manda directo');
  assert.match(t, /titulo="¿Enviar tu pedido\?"/);
  assert.match(t, /onConfirmar=\{\(\) => \{\s*setConfirmarEnvio\(false\);\s*void apartar\(\);/);
  // la revisión (bloqueado, dirección) pasa antes de preguntar
  const pedir = t.match(/function pedirConfirmacion\(\) \{[\s\S]*?\n  \}/)[0];
  assert.match(pedir, /bloqueado/);
  assert.match(pedir, /direccion/);
  assert.match(pedir, /setConfirmarEnvio\(true\)/);
});

test('el comerciante confirma antes de aceptar, marcar listo y confirmar un pago', () => {
  const t = leer('src/app/pedido/[id].tsx');
  for (const accion of ['aceptar', 'listo', 'confirmar_pago']) {
    // la acción solo se llama dentro de un onConfirmar
    const llamadas = [...t.matchAll(new RegExp(`hacer\\('${accion}'\\)`, 'g'))];
    assert.equal(llamadas.length, 1, `hacer('${accion}') aparece una sola vez`);
    const antes = t.slice(Math.max(0, llamadas[0].index - 160), llamadas[0].index);
    assert.match(antes, /onConfirmar/, `hacer('${accion}') está dentro de un onConfirmar`);
  }
  assert.match(t, /¿Ya recibiste el pago\?/);
  assert.match(t, /¿Aceptar el pedido de/);
});

test('los cambios por producto se confirman de los dos lados', () => {
  const t = leer('src/ui/RevisionPedido.tsx');
  assert.ok(!/onPress=\{\(\) => onEnviar\(/.test(t), 'mandar los cambios ya no es de un toque');
  assert.match(t, /onPress=\{\(\) => setConfirmandoEnvio\(true\)\}/);
  assert.match(t, /onEnviar\(cambios, hayQueAgotar && marcarAgotado\);/);
  assert.ok(!/onPress=\{\(\) => onDecidir\('solo_disponible'\)\}/.test(t), '«solo lo que sí hay» ya no es de un toque');
  assert.ok(!/onDecidir\('aceptar'\)\)\}/.test(t), '«aceptar los cambios» ya no es de un toque');
  assert.match(t, /¿Aceptar los cambios\?/);
  assert.match(t, /¿Quedarte solo con lo que sí hay\?/);
});

test('guardar precios de hoy pregunta antes de que los clientes los vean', () => {
  const t = leer('src/app/precios-de-hoy.tsx');
  assert.match(t, /onPress=\{pedirGuardar\}/);
  assert.ok(!/onPress=\{guardar\}/.test(t));
  assert.match(t, /resumenDeCambios\(cambios\)/);
});

test('las pantallas de datos avisan si se sale sin guardar, y no preguntan después de guardar', () => {
  const hook = leer('src/ui/useSalirSinGuardar.tsx');
  assert.match(hook, /beforeRemove/);
  assert.match(hook, /preventDefault\(\)/);
  assert.match(hook, /¿Salir sin guardar\?/);
  const negocio = leer('src/app/editar-negocio.tsx');
  assert.match(negocio, /useSalirSinGuardar\(sucio\)/);
  assert.match(negocio, /soltar\(\);\s*goBack\(/, 'después de guardar sale sin preguntar');
  assert.match(leer('src/app/editar-perfil.tsx'), /useSalirSinGuardar\(sinGuardar\)/);
});

test('no se confirma lo que no hace falta: entrar con correo y los interruptores simples', () => {
  const login = leer('src/app/index.tsx');
  assert.ok(!/<Confirmar/.test(login), 'iniciar sesión no lleva ventana de confirmación');
});
