/**
 * Pruebas de la función del servidor «enviar-notificacion» corriendo el archivo REAL (supabase/functions/enviar-notificacion/index.ts)
 * con una base de datos, un Firebase y un Google de mentira. Se comprueba el recorrido completo de cada petición:
 * quién puede pedir, qué pasa si falta o no sirve la llave de Firebase, el aviso de prueba, los reintentos y que un teléfono
 * que ya no existe se borre (pero un problema de la llave NO borre teléfonos).
 *
 * Se corren con:  npm test
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { before, test } from 'node:test';

const UUID = '3f2b8c1e-5a4d-4e7b-9c0a-1d2e3f4a5b6c';
const TOKEN = 'dRk3xq9wT2yH:APA91bF-ejemplo_de_codigo_de_telefono_0123456789abcdefghijklmnopqrstuvwxyz';
const OTRO_TOKEN = 'eZZ9zz8yy7xx:APA91bG-otro_codigo_de_telefono_0123456789abcdefghijklmnopqrstuvwxyz';

/* ───────── el entorno de mentira ───────── */

const ambiente = new Map();
let manejador;
let fcm = []; // lo que se mandó a Firebase en la prueba actual
let google = []; // lo que se pidió a Google en la prueba actual
let responderGoogle;
let responderFcm;

globalThis.Deno = {
  env: { get: (clave) => ambiente.get(clave) },
  serve: (f) => {
    manejador = f;
  },
};

globalThis.fetch = async (url, init) => {
  const direccion = String(url);
  if (direccion === 'https://oauth2.googleapis.com/token') {
    google.push(String(init?.body));
    return responderGoogle();
  }
  if (direccion.startsWith('https://fcm.googleapis.com/v1/projects/')) {
    const cuerpo = JSON.parse(init.body);
    fcm.push({ direccion, autorizacion: init.headers.authorization, mensaje: cuerpo.message });
    return responderFcm(cuerpo.message.token, fcm.length);
  }
  throw new Error(`Llamada inesperada a ${direccion}`);
};

const json = (status, cuerpo) => new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } });
const googleBien = () => json(200, { access_token: 'pase-de-google', expires_in: 3599 });
const fcmBien = () => json(200, { name: 'projects/x/messages/1' });

/** Una base de datos de mentira con lo justo que usa la función. */
function baseDeMentira({ usuario = 'usuario-1', dispositivos = [], limite = true, plan = null } = {}) {
  const registro = { rpc: [], borrados: [] };
  const consulta = (filas, alTerminar) => {
    const cadena = {
      eq: (col, valor) => {
        filas = filas.filter((f) => f[col] === valor);
        return cadena;
      },
      in: (col, valores) => {
        filas = filas.filter((f) => valores.includes(f[col]));
        return cadena;
      },
      limit: (n) => Promise.resolve({ data: filas.slice(0, n), error: null }),
      then: (ok, mal) => Promise.resolve(alTerminar(filas)).then(ok, mal),
    };
    return cadena;
  };
  const cliente = {
    registro,
    auth: {
      getUser: async (token) => (token === 'sesion-buena' ? { data: { user: { id: usuario } }, error: null } : { data: { user: null }, error: { message: 'no' } }),
    },
    rpc: async (nombre, args) => {
      registro.rpc.push({ nombre, args });
      if (nombre === 'ia_limite') return { data: typeof limite === 'function' ? limite(args.p_clave) : limite, error: null };
      if (nombre === 'notif_preparar') return { data: plan, error: null };
      return { data: null, error: { code: 'x' } };
    },
    from: (tabla) => ({
      select: () => consulta(dispositivos, () => ({ data: dispositivos, error: null })),
      delete: () => consulta(dispositivos, (filas) => {
        registro.borrados.push({ tabla, tokens: filas.map((f) => f.token) });
        return { data: null, error: null };
      }),
    }),
  };
  return cliente;
}

/** Llama a la función como lo haría la app. */
async function llamar(cuerpo, { sesion = 'sesion-buena', metodo = 'POST', crudo } = {}) {
  const cabeceras = { 'content-type': 'application/json' };
  if (sesion) cabeceras.authorization = `Bearer ${sesion}`;
  const respuesta = await manejador(new Request('https://x.supabase.co/functions/v1/enviar-notificacion', {
    method: metodo,
    headers: cabeceras,
    body: metodo === 'POST' ? (crudo ?? JSON.stringify(cuerpo)) : undefined,
  }));
  return { status: respuesta.status, cuerpo: await respuesta.json().catch(() => null) };
}

async function llaveDeMentira() {
  const par = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const pkcs8 = Buffer.from(await crypto.subtle.exportKey('pkcs8', par.privateKey)).toString('base64');
  const pem = `-----BEGIN PRIVATE KEY-----\n${pkcs8.match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----\n`;
  return JSON.stringify({ type: 'service_account', project_id: 'mercaboot-prueba', client_email: 'avisos@mercaboot-prueba.iam.gserviceaccount.com', private_key: pem });
}

let llave;
const preparar = (opciones) => {
  fcm = [];
  google = [];
  responderGoogle = googleBien;
  responderFcm = fcmBien;
  globalThis.__clienteFalso = baseDeMentira(opciones);
  ambiente.set('SUPABASE_URL', 'https://x.supabase.co');
  ambiente.set('SUPABASE_SERVICE_ROLE_KEY', 'llave-de-administrador-falsa');
  ambiente.set('FCM_SERVICE_ACCOUNT', llave);
  return globalThis.__clienteFalso;
};

before(async () => {
  llave = await llaveDeMentira();
  register('./ayuda/resolver-npm.mjs', import.meta.url);
  await import('../supabase/functions/enviar-notificacion/index.ts');
  assert.equal(typeof manejador, 'function', 'la función real se registró con Deno.serve');
});

/* ───────── quién puede pedir y qué se acepta ───────── */

test('sin sesión o con una sesión que no sirve: 401, y no se toca nada', async () => {
  const bd = preparar();
  assert.equal((await llamar({ tipo: 'prueba', token: TOKEN }, { sesion: null })).status, 401);
  assert.equal((await llamar({ tipo: 'prueba', token: TOKEN }, { sesion: 'cualquier-cosa' })).status, 401);
  assert.equal(bd.registro.rpc.length, 0);
  assert.equal(fcm.length, 0);
});

test('peticiones mal hechas: método, JSON, tipo y tamaño', async () => {
  preparar();
  assert.equal((await llamar(null, { metodo: 'GET' })).status, 405);
  assert.equal((await llamar(null, { crudo: 'esto no es json' })).status, 400);
  assert.equal((await llamar({ tipo: 'borrar-todo', id: UUID })).status, 400);
  assert.equal((await llamar({ tipo: 'mensaje', id: 'no-uuid' })).status, 400);
  assert.equal((await llamar({ tipo: 'prueba' })).status, 400, 'la prueba sin código de teléfono');
  assert.equal((await llamar({ tipo: 'mensaje', id: UUID, relleno: 'x'.repeat(2000) })).status, 413);
  assert.equal(fcm.length, 0);
});

/* ───────── la llave de Firebase ───────── */

test('sin la llave de Firebase: no hace nada y lo dice (sin gastar el «ya se avisó»)', async () => {
  const bd = preparar();
  ambiente.delete('FCM_SERVICE_ACCOUNT');
  const r = await llamar({ tipo: 'mensaje', id: UUID });
  assert.deepEqual(r, { status: 200, cuerpo: { ok: true, enviado: 0, motivo: 'sin_firebase' } });
  assert.equal(bd.registro.rpc.length, 0, 'ni siquiera se le pregunta a la base de datos');
  assert.equal(google.length + fcm.length, 0);
});

test('la llave pegada NO es la de la cuenta de servicio (por ejemplo, el google-services.json): «llave_invalida»', async () => {
  const bd = preparar();
  ambiente.set('FCM_SERVICE_ACCOUNT', JSON.stringify({ project_info: { project_id: 'mercaboot-prueba' }, client: [], configuration_version: '1' }));
  assert.deepEqual((await llamar({ tipo: 'mensaje', id: UUID })).cuerpo, { ok: true, enviado: 0, motivo: 'llave_invalida' });
  ambiente.set('FCM_SERVICE_ACCOUNT', 'texto cualquiera');
  assert.equal((await llamar({ tipo: 'prueba', token: TOKEN })).cuerpo.motivo, 'llave_invalida');
  assert.equal(bd.registro.rpc.length, 0);
});

test('si Google no acepta la llave: 503 y NO se gasta el «ya se avisó» de la base de datos', async () => {
  // (Esta prueba va antes de cualquier envío bueno: la función guarda el pase de Google durante una hora)
  const bd = preparar({ dispositivos: [{ token: TOKEN, usuario_id: 'usuario-1' }], plan: { ok: true, tokens: [TOKEN], titulo: 'a', cuerpo: 'b', ruta: '/', canal: 'mensajes', tipo: 'mensaje' } });
  responderGoogle = () => json(400, { error: 'invalid_grant' });
  const r = await llamar({ tipo: 'mensaje', id: UUID });
  assert.equal(r.status, 503);
  assert.equal(r.cuerpo.codigo, 'firebase_no_disponible');
  assert.equal(bd.registro.rpc.some((x) => x.nombre === 'notif_preparar'), false, 'notif_preparar no se llamó: el aviso no se pierde');
  assert.equal(fcm.length, 0);
  assert.equal((await llamar({ tipo: 'prueba', token: TOKEN })).status, 503);
});

/* ───────── el aviso de prueba ───────── */

test('prueba: se manda SOLO al teléfono pedido, por el canal que salta arriba de la pantalla', async () => {
  const bd = preparar({ dispositivos: [{ token: TOKEN, usuario_id: 'usuario-1' }, { token: OTRO_TOKEN, usuario_id: 'usuario-1' }] });
  const r = await llamar({ tipo: 'prueba', token: TOKEN });
  assert.deepEqual(r, { status: 200, cuerpo: { ok: true, enviado: 1, fallidos: 0, quitados: 0 } });
  assert.equal(fcm.length, 1);
  assert.equal(fcm[0].mensaje.token, TOKEN);
  assert.equal(fcm[0].direccion, 'https://fcm.googleapis.com/v1/projects/mercaboot-prueba/messages:send');
  assert.equal(fcm[0].autorizacion, 'Bearer pase-de-google');
  assert.equal(fcm[0].mensaje.android.priority, 'HIGH');
  // Como todos los avisos: «notification» normal (lo dibuja Android aunque la app esté cerrada), por el canal «mensajes»
  assert.equal(fcm[0].mensaje.notification.title.length > 0, true);
  assert.equal(fcm[0].mensaje.android.notification.channel_id, 'mensajes');
  assert.equal(fcm[0].mensaje.data.canal, 'mensajes');
  assert.equal(fcm[0].mensaje.data.categoryId, 'mensaje');
  assert.equal(fcm[0].mensaje.data.tipo, 'prueba');
  assert.equal(bd.registro.rpc.some((x) => x.nombre === 'notif_preparar'), false, 'la prueba no pasa por la base de datos de avisos');
  assert.equal(bd.registro.rpc.find((x) => x.nombre === 'ia_limite' && x.args.p_clave === 'notif_prueba').args.p_tope, 12);
});

test('prueba: un código de teléfono que NO es de esta cuenta no recibe nada (nadie puede mandar avisos a teléfonos ajenos)', async () => {
  preparar({ dispositivos: [{ token: TOKEN, usuario_id: 'otra-persona' }] });
  const r = await llamar({ tipo: 'prueba', token: TOKEN });
  assert.deepEqual(r.cuerpo, { ok: true, enviado: 0, motivo: 'sin_dispositivos' });
  assert.equal(fcm.length, 0);
});

test('prueba: Firebase dice que el teléfono ya no existe → se borra de la lista y se le dice a la persona', async () => {
  const bd = preparar({ dispositivos: [{ token: TOKEN, usuario_id: 'usuario-1' }] });
  responderFcm = () => json(404, { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } });
  const r = await llamar({ tipo: 'prueba', token: TOKEN });
  assert.deepEqual(r.cuerpo, { ok: true, enviado: 0, fallidos: 0, quitados: 1, motivo: 'telefono_invalido' });
  assert.deepEqual(bd.registro.borrados, [{ tabla: 'dispositivos', tokens: [TOKEN] }]);
});

test('prueba: si Firebase rechaza por la configuración (API apagada) se dice por qué y NO se borra el teléfono', async () => {
  const bd = preparar({ dispositivos: [{ token: TOKEN, usuario_id: 'usuario-1' }] });
  responderFcm = () => json(403, { error: { status: 'PERMISSION_DENIED', message: 'API desactivada', details: [{ reason: 'SERVICE_DISABLED' }] } });
  const r = await llamar({ tipo: 'prueba', token: TOKEN });
  assert.deepEqual(r.cuerpo, { ok: true, enviado: 0, fallidos: 1, quitados: 0, motivo: 'firebase_rechazo', detalle: 'SERVICE_DISABLED' });
  assert.deepEqual(bd.registro.borrados, []);
  assert.equal(fcm.length, 1, 'un 403 no se reintenta');
});

test('prueba: si Firebase está saturado (503) se intenta una vez más y llega', async () => {
  preparar({ dispositivos: [{ token: TOKEN, usuario_id: 'usuario-1' }] });
  responderFcm = (_token, numero) => (numero === 1 ? json(503, { error: { status: 'UNAVAILABLE' } }) : fcmBien());
  const r = await llamar({ tipo: 'prueba', token: TOKEN });
  assert.deepEqual(r.cuerpo, { ok: true, enviado: 1, fallidos: 0, quitados: 0 });
  assert.equal(fcm.length, 2);
});

test('prueba: si Firebase sigue saturado en el segundo intento, se avisa (y son solo dos intentos)', async () => {
  preparar({ dispositivos: [{ token: TOKEN, usuario_id: 'usuario-1' }] });
  responderFcm = () => json(503, { error: { status: 'UNAVAILABLE' } });
  const r = await llamar({ tipo: 'prueba', token: TOKEN });
  assert.equal(r.cuerpo.motivo, 'firebase_rechazo');
  assert.equal(r.cuerpo.detalle, 'UNAVAILABLE');
  assert.equal(fcm.length, 2);
});

test('prueba: tope de pruebas por hora', async () => {
  preparar({ dispositivos: [{ token: TOKEN, usuario_id: 'usuario-1' }], limite: (clave) => clave !== 'notif_prueba' });
  const r = await llamar({ tipo: 'prueba', token: TOKEN });
  assert.equal(r.status, 429);
  assert.equal(r.cuerpo.codigo, 'limite_prueba');
  assert.equal(fcm.length, 0);
});

/* ───────── los avisos de verdad (mensaje, pedido, aviso, producto) ───────── */

const PLAN = { ok: true, titulo: 'Tienda Lupita', cuerpo: 'Sí hay aguacate', ruta: `/chat-cliente/${UUID}`, canal: 'mensajes', tipo: 'mensaje' };

test('mensaje: la base de datos decide a quién y con qué texto; la función lo manda a cada teléfono', async () => {
  const bd = preparar({ plan: { ...PLAN, tokens: [TOKEN, OTRO_TOKEN] } });
  const r = await llamar({ tipo: 'mensaje', id: UUID });
  assert.deepEqual(r.cuerpo, { ok: true, enviado: 2, fallidos: 0, quitados: 0 });
  assert.deepEqual(fcm.map((f) => f.mensaje.token).sort(), [OTRO_TOKEN, TOKEN].sort());
  // El aviso de un mensaje va como «notification» normal: Android lo dibuja aunque la app esté cerrada
  assert.deepEqual(fcm[0].mensaje.notification, { title: 'Tienda Lupita', body: 'Sí hay aguacate' });
  assert.equal(fcm[0].mensaje.android.notification.channel_id, 'mensajes');
  assert.equal(fcm[0].mensaje.data.categoryId, 'mensaje');
  assert.equal(fcm[0].mensaje.data.canal, 'mensajes');
  assert.equal(fcm[0].mensaje.data.ruta, `/chat-cliente/${UUID}`);
  const preparar_ = bd.registro.rpc.find((x) => x.nombre === 'notif_preparar');
  assert.deepEqual(preparar_.args, { p_quien: 'usuario-1', p_tipo: 'mensaje', p_id: UUID });
});

test('mensaje: un teléfono que ya no existe se quita de la lista; los demás sí reciben el aviso', async () => {
  const bd = preparar({ plan: { ...PLAN, tokens: [TOKEN, OTRO_TOKEN] }, dispositivos: [{ token: TOKEN, usuario_id: 'a' }, { token: OTRO_TOKEN, usuario_id: 'b' }] });
  responderFcm = (token) => (token === OTRO_TOKEN ? json(404, { error: { status: 'NOT_FOUND' } }) : fcmBien());
  const r = await llamar({ tipo: 'mensaje', id: UUID });
  assert.deepEqual(r.cuerpo, { ok: true, enviado: 1, fallidos: 0, quitados: 1 });
  assert.deepEqual(bd.registro.borrados, [{ tabla: 'dispositivos', tokens: [OTRO_TOKEN] }]);
});

test('mensaje: lo que la base de datos no autoriza no se manda (repetido, apagado, sin teléfonos…)', async () => {
  for (const motivo of ['repetido', 'apagado', 'sin_dispositivos', 'no_autorizado', 'no_aplica']) {
    preparar({ plan: { ok: false, motivo } });
    assert.deepEqual((await llamar({ tipo: 'mensaje', id: UUID })).cuerpo, { ok: true, enviado: 0, motivo });
  }
  preparar({ plan: { ok: true, tokens: [] } });
  assert.equal((await llamar({ tipo: 'mensaje', id: UUID })).cuerpo.enviado, 0);
  assert.equal(fcm.length, 0);
});

test('mensaje: el tope de avisos por hora corta antes de mandar nada', async () => {
  preparar({ plan: { ...PLAN, tokens: [TOKEN] }, limite: false });
  assert.deepEqual(await llamar({ tipo: 'mensaje', id: UUID }), { status: 429, cuerpo: { ok: false, codigo: 'limite' } });
  assert.equal(fcm.length, 0);
});

test('aviso de una tienda: además del tope por hora, hay un tope por día', async () => {
  preparar({ plan: { ...PLAN, canal: 'avisos', tipo: 'aviso', tokens: [TOKEN] }, limite: (clave) => clave !== 'notif_aviso_dia' });
  const r = await llamar({ tipo: 'aviso', id: UUID });
  assert.equal(r.status, 429);
  assert.equal(r.cuerpo.codigo, 'limite_diario');
});

test('mensaje: si Firebase rechaza por la llave, se cuenta como fallido (no se borra el teléfono)', async () => {
  const bd = preparar({ plan: { ...PLAN, tokens: [TOKEN] }, dispositivos: [{ token: TOKEN, usuario_id: 'a' }] });
  responderFcm = () => json(403, { error: { status: 'PERMISSION_DENIED' } });
  const r = await llamar({ tipo: 'mensaje', id: UUID });
  assert.deepEqual(r.cuerpo, { ok: true, enviado: 0, fallidos: 1, quitados: 0 });
  assert.deepEqual(bd.registro.borrados, []);
});
