/**
 * Pruebas automáticas de los avisos al teléfono (la parte que no depende de Android ni de Supabase).
 * Se corren con:  npm test   (necesita Node 22.18 o más nuevo; GitHub las corre solo en cada subida).
 *
 * Cubren: lo que acepta y rechaza la función del servidor, el mensaje que se le manda a Firebase, la firma con la llave de la
 * cuenta de servicio, qué se entiende cuando Firebase rechaza un aviso y qué se le dice a la persona en la pantalla de prueba.
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { interpretarPrueba, debeMostrarEjemplo, mensajeDePrueba, rutaDeAviso, servidorNoListo } from '../src/lib/avisosLogica.ts';
import { CATEGORIA_MENSAJE } from '../src/lib/respuestaLogica.ts';
import {
  AVISO_DE_PRUEBA,
  CATEGORIA_DE_MENSAJE,
  codigoDeErrorFcm,
  construirMensaje,
  crearJwt,
  esReintentable,
  esTelefonoInvalido,
  leerCuentaDeServicio,
  leerPeticion,
  limpiarTexto,
  repartir,
  rutaSegura,
} from '../supabase/functions/enviar-notificacion/logica.ts';

const UUID = '3f2b8c1e-5a4d-4e7b-9c0a-1d2e3f4a5b6c';
const TOKEN = 'dRk3xq9wT2yH:APA91bF-ejemplo_de_codigo_de_telefono_0123456789abcdefghijklmnopqrstuvwxyz';

/* ───────── lo que acepta la función del servidor ───────── */

test('leerPeticion: los avisos de siempre piden tipo + id (UUID)', () => {
  assert.deepEqual(leerPeticion({ tipo: 'mensaje', id: UUID.toUpperCase() }), { tipo: 'mensaje', id: UUID });
  for (const tipo of ['pedido', 'aviso', 'producto']) assert.equal(leerPeticion({ tipo, id: UUID })?.tipo, tipo);
  assert.equal(leerPeticion({ tipo: 'mensaje' }), null, 'sin id');
  assert.equal(leerPeticion({ tipo: 'mensaje', id: 'no-es-uuid' }), null);
  assert.equal(leerPeticion({ tipo: 'borrar-todo', id: UUID }), null, 'tipo desconocido');
  assert.equal(leerPeticion(null), null);
  assert.equal(leerPeticion('hola'), null);
  assert.equal(leerPeticion({ id: UUID }), null);
});

test('leerPeticion: la prueba pide el código del teléfono, no un id', () => {
  assert.deepEqual(leerPeticion({ tipo: 'prueba', token: TOKEN }), { tipo: 'prueba', id: '', token: TOKEN });
  assert.equal(leerPeticion({ tipo: 'prueba', token: `  ${TOKEN}  `, id: 'x' })?.token, TOKEN, 'se recortan los espacios de los lados');
  assert.equal(leerPeticion({ tipo: 'prueba' }), null, 'sin código');
  assert.equal(leerPeticion({ tipo: 'prueba', token: 'corto' }), null);
  assert.equal(leerPeticion({ tipo: 'prueba', token: 'a'.repeat(1001) }), null);
  assert.equal(leerPeticion({ tipo: 'prueba', token: `${TOKEN} con espacios dentro` }), null);
  assert.equal(leerPeticion({ tipo: 'prueba', token: 12345678901234567890 }), null);
});

/* ───────── el mensaje que se le manda a Firebase ───────── */

test('construirMensaje: los avisos de siempre (pedido, tienda, producto) llevan «notification», prioridad alta, canal y pantalla a abrir', () => {
  const { message } = construirMensaje(TOKEN, { titulo: 'Tienda Lupita', cuerpo: 'Ya hay aguacate', ruta: '/negocio/lupita', canal: 'avisos', tipo: 'aviso' });
  assert.equal(message.token, TOKEN);
  assert.deepEqual(message.notification, { title: 'Tienda Lupita', body: 'Ya hay aguacate' });
  assert.deepEqual(message.data, { ruta: '/negocio/lupita', tipo: 'aviso', canal: 'avisos' });
  assert.deepEqual(message.android, { priority: 'HIGH', notification: { channel_id: 'avisos' } });
});

test('construirMensaje: un canal raro cae en «avisos», una ruta rara en «/» y el título vacío en «Mercaboot»', () => {
  const { message } = construirMensaje(TOKEN, { titulo: '   ', cuerpo: 'x', ruta: 'https://malo.example/robar', canal: 'otro', tipo: 'aviso' });
  assert.equal(message.notification.title, 'Mercaboot');
  assert.equal(message.data.ruta, '/');
  assert.equal(message.data.canal, 'avisos');
  assert.equal(message.android.notification.channel_id, 'avisos');
});

test('construirMensaje: el aviso de un MENSAJE también va como «notification» (Android lo dibuja aunque la app esté cerrada)', () => {
  const { message } = construirMensaje(TOKEN, { titulo: 'Tienda Lupita', cuerpo: 'Sí hay aguacate', ruta: `/chat-cliente/${UUID}`, canal: 'mensajes', tipo: 'mensaje' });
  assert.equal(message.token, TOKEN);
  // Con «notification», Google Play Services lo muestra solo: no depende de que el teléfono deje despertar la app (con «solo datos» en
  // un Samsung no salía nada). Por eso «title», «message» y «channelId» ya no van en `data`.
  assert.deepEqual(message.notification, { title: 'Tienda Lupita', body: 'Sí hay aguacate' });
  assert.deepEqual(message.data, { ruta: `/chat-cliente/${UUID}`, tipo: 'mensaje', canal: 'mensajes', categoryId: CATEGORIA_MENSAJE });
  assert.deepEqual(message.android, { priority: 'HIGH', notification: { channel_id: 'mensajes' } });
  for (const v of Object.values(message.data)) assert.equal(typeof v, 'string', 'FCM solo acepta textos en data');
});

test('construirMensaje: NINGÚN aviso va como «solo datos» (siempre lleva notification con título)', () => {
  for (const [canal, tipo] of [['mensajes', 'mensaje'], ['mensajes', 'prueba'], ['pedidos', 'pedido'], ['avisos', 'aviso'], ['avisos', 'producto']]) {
    const { message } = construirMensaje(TOKEN, { titulo: 'T', cuerpo: 'c', ruta: '/', canal, tipo });
    assert.ok(message.notification?.title, `${tipo} debe llevar notification`);
    assert.equal(message.android.notification.channel_id, canal);
    assert.equal(message.data.title, undefined, 'el título no se repite en data');
    assert.equal(message.data.message, undefined);
  }
});

test('construirMensaje: el aviso de mensaje también se limpia (título vacío, ruta rara, texto largo)', () => {
  const { message } = construirMensaje(TOKEN, { titulo: '  ', cuerpo: `hola\n\n${'a'.repeat(300)}`, ruta: 'https://malo.example', canal: 'mensajes', tipo: 'mensaje' });
  assert.equal(message.notification.title, 'Mercaboot');
  assert.equal(message.data.ruta, '/');
  assert.ok(message.notification.body.length <= 160);
  assert.ok(!/[\n\r]/.test(message.notification.body));
});

test('construirMensaje: un mensaje por un canal que no es «mensajes» no lleva botón (no hay a dónde contestar)', () => {
  const { message } = construirMensaje(TOKEN, { titulo: 'x', cuerpo: 'y', ruta: '/', canal: 'pedidos', tipo: 'mensaje' });
  assert.ok(message.notification, 'sigue como aviso normal');
  assert.equal(message.data.categoryId, undefined);
});

test('el nombre del grupo de botones es el mismo en el servidor y en la app', () => {
  assert.equal(CATEGORIA_DE_MENSAJE, CATEGORIA_MENSAJE);
});

test('el aviso de prueba sale por el canal que salta arriba de la pantalla y no abre nada raro', () => {
  assert.equal(AVISO_DE_PRUEBA.canal, 'mensajes');
  const { message } = construirMensaje(TOKEN, AVISO_DE_PRUEBA);
  assert.equal(message.android.priority, 'HIGH');
  assert.equal(message.android.notification.channel_id, 'mensajes');
  assert.equal(message.data.ruta, '/');
  assert.equal(message.data.tipo, 'prueba', 'la app sabe que contestarlo no escribe en ningún chat');
  assert.equal(message.data.categoryId, CATEGORIA_MENSAJE);
  assert.ok(message.notification.body.length > 5);
});

test('rutaSegura y limpiarTexto', () => {
  assert.equal(rutaSegura('/pedido/abc-123'), '/pedido/abc-123');
  for (const mala of ['//malo.example', 'https://malo.example', 'pedido/1', '/a//b', '/' + 'a'.repeat(200), 42, null]) assert.equal(rutaSegura(mala), '/');
  assert.equal(limpiarTexto('hola\n\n  mundo\t!', 50), 'hola mundo !');
  assert.equal(limpiarTexto('x'.repeat(100), 10).length, 10);
  assert.equal(limpiarTexto(undefined, 10), '');
});

/* ───────── la llave de la cuenta de servicio y la firma ───────── */

async function cuentaDePrueba() {
  const par = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const pkcs8 = Buffer.from(await crypto.subtle.exportKey('pkcs8', par.privateKey)).toString('base64');
  const pem = `-----BEGIN PRIVATE KEY-----\n${pkcs8.match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----\n`;
  const json = JSON.stringify({ type: 'service_account', project_id: 'mercaboot-prueba', client_email: 'avisos@mercaboot-prueba.iam.gserviceaccount.com', private_key: pem });
  return { json, publica: par.publicKey };
}

test('leerCuentaDeServicio: acepta la llave buena y rechaza lo que NO es la llave', async () => {
  const { json } = await cuentaDePrueba();
  const cuenta = leerCuentaDeServicio(json);
  assert.equal(cuenta?.project_id, 'mercaboot-prueba');
  assert.equal(leerCuentaDeServicio(undefined), null);
  assert.equal(leerCuentaDeServicio(''), null);
  assert.equal(leerCuentaDeServicio('no es json'), null);
  // El error más común: pegar el google-services.json (el de la app) en vez de la llave de la cuenta de servicio
  assert.equal(leerCuentaDeServicio(JSON.stringify({ project_info: { project_id: 'mercaboot-prueba' }, client: [], configuration_version: '1' })), null);
  assert.equal(leerCuentaDeServicio(JSON.stringify({ project_id: 'mercaboot-prueba', client_email: 'a@b.c', private_key: 'no es una llave' })), null);
});

test('crearJwt: el pase que se le pide a Google viene firmado con la llave y trae lo que Google exige', async () => {
  const { json, publica } = await cuentaDePrueba();
  const cuenta = leerCuentaDeServicio(json);
  const jwt = await crearJwt(cuenta, 1_800_000_000);
  const [cabecera, carga, firma] = jwt.split('.');
  const decodificar = (t) => JSON.parse(Buffer.from(t, 'base64url').toString('utf8'));
  assert.deepEqual(decodificar(cabecera), { alg: 'RS256', typ: 'JWT' });
  assert.deepEqual(decodificar(carga), {
    iss: 'avisos@mercaboot-prueba.iam.gserviceaccount.com',
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: 1_800_000_000,
    exp: 1_800_000_000 + 3300,
  });
  const valida = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', publica, Buffer.from(firma, 'base64url'), new TextEncoder().encode(`${cabecera}.${carga}`));
  assert.equal(valida, true, 'la firma se puede comprobar con la llave pública');
  assert.ok(!jwt.includes('PRIVATE KEY'));
});

/* ───────── cuando Firebase rechaza un aviso ───────── */

test('esTelefonoInvalido: solo cuando Firebase dice que ese teléfono ya no existe', () => {
  assert.equal(esTelefonoInvalido(404, null), true);
  assert.equal(esTelefonoInvalido(404, { error: { status: 'NOT_FOUND' } }), true);
  assert.equal(esTelefonoInvalido(400, { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } }), true);
  assert.equal(esTelefonoInvalido(400, { error: { status: 'INVALID_ARGUMENT', message: 'The registration token is not a valid FCM registration token' } }), true);
  assert.equal(esTelefonoInvalido(403, { error: { status: 'PERMISSION_DENIED' } }), false, 'un problema de la llave NO borra teléfonos');
  assert.equal(esTelefonoInvalido(500, { error: { status: 'INTERNAL' } }), false);
  assert.equal(esTelefonoInvalido(200, null), false);
});

test('codigoDeErrorFcm: una palabra que dice qué arreglar', () => {
  assert.equal(codigoDeErrorFcm(404, { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } }), 'UNREGISTERED');
  assert.equal(
    codigoDeErrorFcm(403, { error: { status: 'PERMISSION_DENIED', message: 'Firebase Cloud Messaging API has not been used…', details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'SERVICE_DISABLED' }] } }),
    'SERVICE_DISABLED',
  );
  assert.equal(codigoDeErrorFcm(403, { error: { status: 'PERMISSION_DENIED' } }), 'PERMISSION_DENIED');
  assert.equal(codigoDeErrorFcm(403, { error: { status: 'PERMISSION_DENIED', details: [{ errorCode: 'SENDER_ID_MISMATCH' }] } }), 'SENDER_ID_MISMATCH');
  assert.equal(codigoDeErrorFcm(500, null), 'HTTP_500');
  assert.equal(codigoDeErrorFcm(502, { error: { status: 'texto raro en minúsculas con espacios' } }), 'HTTP_502');
  assert.equal(codigoDeErrorFcm(400, { error: { details: 'no es una lista' } }), 'HTTP_400');
});

test('esReintentable: solo lo que suele pasar solo', () => {
  for (const s of [429, 500, 502, 503, 504]) assert.equal(esReintentable(s), true, String(s));
  for (const s of [200, 400, 401, 403, 404]) assert.equal(esReintentable(s), false, String(s));
});

test('repartir: grupos del mismo tamaño', () => {
  assert.deepEqual(repartir([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(repartir([], 3), []);
  assert.deepEqual(repartir([1, 2], 0), [[1], [2]], 'un tamaño inválido no cuelga el programa');
});

/* ───────── la app: qué se entiende y qué se le dice a la persona ───────── */

test('rutaDeAviso: solo pantallas de la app', () => {
  for (const ok of [`/chat-cliente/${UUID}`, `/chat-negocio/${UUID}`, `/pedido/${UUID}`, `/negocio/${UUID}`]) assert.equal(rutaDeAviso(ok), ok);
  for (const mal of ['/', '', 'https://malo.example', '//malo.example', '/pedido/', '/pedido/../x', '/admin/1', '/pedido/a b', `/pedido/${'a'.repeat(81)}`, null, 5]) {
    assert.equal(rutaDeAviso(mal), null, String(mal));
  }
});

test('servidorNoListo', () => {
  assert.equal(servidorNoListo('sin_firebase'), true);
  assert.equal(servidorNoListo('llave_invalida'), true);
  for (const otro of ['sin_dispositivos', 'apagado', 'repetido', undefined, null]) assert.equal(servidorNoListo(otro), false);
});

test('interpretarPrueba: cada cosa que puede contestar el servidor', () => {
  const ok = (cuerpo) => interpretarPrueba({ status: 200, cuerpo });
  assert.deepEqual(ok({ ok: true, enviado: 1, fallidos: 0, quitados: 0 }), { estado: 'enviado' });
  assert.deepEqual(ok({ ok: true, enviado: 0, motivo: 'sin_firebase' }), { estado: 'servidor-sin-llave' });
  assert.deepEqual(ok({ ok: true, enviado: 0, motivo: 'llave_invalida' }), { estado: 'llave-invalida' });
  assert.deepEqual(ok({ ok: true, enviado: 0, motivo: 'sin_dispositivos' }), { estado: 'telefono-no-registrado' });
  assert.deepEqual(ok({ ok: true, enviado: 0, quitados: 1, motivo: 'telefono_invalido' }), { estado: 'telefono-invalido' });
  assert.deepEqual(ok({ ok: true, enviado: 0, fallidos: 1, motivo: 'firebase_rechazo', detalle: 'SERVICE_DISABLED' }), { estado: 'firebase-rechazo', codigo: 'SERVICE_DISABLED' });
  assert.deepEqual(ok({ ok: true, enviado: 0, fallidos: 1, motivo: 'firebase_rechazo', detalle: 'texto <raro>' }), { estado: 'firebase-rechazo', codigo: 'DESCONOCIDO' });
  assert.deepEqual(ok({ ok: true, enviado: 0 }), { estado: 'error' }, 'si no se mandó nada y no dice por qué, no se canta victoria');
  assert.deepEqual(ok(null), { estado: 'error' });
  assert.deepEqual(interpretarPrueba({ status: 401, cuerpo: { ok: false, codigo: 'sin_sesion' } }), { estado: 'sin-sesion' });
  assert.deepEqual(interpretarPrueba({ status: 429, cuerpo: { ok: false, codigo: 'limite_prueba' } }), { estado: 'limite' });
  assert.deepEqual(interpretarPrueba({ status: 503, cuerpo: { ok: false, codigo: 'firebase_no_disponible' } }), { estado: 'llave-invalida' });
  assert.deepEqual(interpretarPrueba({ status: 500, cuerpo: { ok: false, codigo: 'configuracion' } }), { estado: 'error' });
  assert.deepEqual(interpretarPrueba({ status: null, cuerpo: null }), { estado: 'sin-internet' });
});

test('mensajeDePrueba: todos los casos tienen título y texto en español sencillo, y el tono correcto', () => {
  const casos = [
    { estado: 'enviado' },
    { estado: 'no-disponible' },
    { estado: 'sin-permiso' },
    { estado: 'sin-codigo' },
    { estado: 'sin-registro' },
    { estado: 'servidor-sin-llave' },
    { estado: 'llave-invalida' },
    { estado: 'telefono-no-registrado' },
    { estado: 'telefono-invalido' },
    { estado: 'firebase-rechazo', codigo: 'SERVICE_DISABLED' },
    { estado: 'firebase-rechazo', codigo: 'PERMISSION_DENIED' },
    { estado: 'firebase-rechazo', codigo: 'SENDER_ID_MISMATCH' },
    { estado: 'firebase-rechazo', codigo: 'CODIGO_NUEVO' },
    { estado: 'limite' },
    { estado: 'sin-sesion' },
    { estado: 'sin-internet' },
    { estado: 'error' },
  ];
  for (const c of casos) {
    const m = mensajeDePrueba(c);
    assert.ok(m.titulo.length > 3 && m.texto.length > 10, c.estado);
    assert.ok(['ok', 'aviso', 'error'].includes(m.tono), c.estado);
    assert.ok(!/undefined|\[object/.test(m.titulo + m.texto), `${c.estado} no debe mostrar «undefined»`);
  }
  assert.equal(mensajeDePrueba({ estado: 'enviado' }).tono, 'ok');
  assert.equal(mensajeDePrueba({ estado: 'sin-permiso' }).ajustes, true, 'si el permiso está bloqueado se ofrece abrir los ajustes');
  assert.match(mensajeDePrueba({ estado: 'firebase-rechazo', codigo: 'CODIGO_NUEVO' }).texto, /CODIGO_NUEVO/, 'un código desconocido se muestra tal cual');
  assert.match(mensajeDePrueba({ estado: 'servidor-sin-llave' }).texto, /FCM_SERVICE_ACCOUNT/);
});

test('debeMostrarEjemplo: solo cuando falta algo del lado del servidor', () => {
  assert.equal(debeMostrarEjemplo({ estado: 'servidor-sin-llave' }), true);
  assert.equal(debeMostrarEjemplo({ estado: 'llave-invalida' }), true);
  assert.equal(debeMostrarEjemplo({ estado: 'enviado' }), false);
  assert.equal(debeMostrarEjemplo({ estado: 'sin-permiso' }), false);
});
