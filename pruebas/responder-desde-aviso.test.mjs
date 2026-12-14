/**
 * Pruebas de «Responder desde el aviso»: el botón «Responder» (con cuadro para escribir) que llevan los avisos de mensaje en
 * Android. Se corren con:  npm test
 *
 * Cubren: cómo se lee lo que entrega Android, a qué conversación va la respuesta (comerciante y cliente), el orden de los pasos
 * (no se manda dos veces, nunca se queda callado si falla), la prueba que no escribe en ningún chat, y que todo esté conectado
 * (archivo de arranque, tarea, grupo de botones, servidor).
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  ACCION_RESPONDER,
  CATEGORIA_MENSAJE,
  destinoDeRespuesta,
  enviarRespuesta,
  esRespuestaDeAviso,
  leerRespuesta,
  MAX_MENSAJE,
  TAREA_DE_AVISOS,
  TEXTO_DEL_FALLO,
} from '../src/lib/respuestaLogica.ts';

const CONV = '3f2b8c1e-5a4d-4e7b-9c0a-1d2e3f4a5b6c';
const YO = '11111111-2222-4333-8444-555555555555';
const MENSAJE_NUEVO = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

/** Lo que entrega Android al tocar «Responder» (la misma forma en la app abierta y en la tarea de segundo plano). */
function carga({ accion = ACCION_RESPONDER, texto = 'Sí, ya llegó', ruta = `/chat-cliente/${CONV}`, aviso = '0:1700000000000%abc', tipo = 'mensaje' } = {}) {
  return { actionIdentifier: accion, userText: texto, notification: { date: 1, request: { identifier: aviso, content: { title: 'Tienda', body: 'Hola', data: { ruta, tipo } } } } };
}

/* ───────── lo que se lee ───────── */

test('leerRespuesta: lee el texto, el aviso y la pantalla del chat', () => {
  assert.deepEqual(leerRespuesta(carga()), { aviso: '0:1700000000000%abc', texto: 'Sí, ya llegó', ruta: `/chat-cliente/${CONV}`, tipo: 'mensaje' });
  assert.equal(leerRespuesta(carga({ texto: '   hola   ' })).texto, 'hola', 'sin espacios de los lados');
});

test('leerRespuesta: lo que no es una respuesta o viene incompleto se ignora (sin fallar)', () => {
  assert.equal(leerRespuesta(carga({ accion: 'expo.modules.notifications.actions.DEFAULT' })), null, 'tocar el aviso no es responder');
  assert.equal(leerRespuesta(carga({ texto: '' })), null, 'sin texto no hay qué mandar');
  assert.equal(leerRespuesta(carga({ texto: '   \n ' })), null);
  assert.equal(leerRespuesta(carga({ aviso: '' })), null, 'sin identificador del aviso no se puede evitar el doble envío');
  assert.equal(leerRespuesta(carga({ aviso: 'x'.repeat(301) })), null);
  for (const raro of [null, undefined, 5, 'hola', [], {}, { actionIdentifier: ACCION_RESPONDER }, { actionIdentifier: ACCION_RESPONDER, userText: 'hola' }]) {
    assert.equal(leerRespuesta(raro), null);
  }
  assert.equal(leerRespuesta({ actionIdentifier: ACCION_RESPONDER, userText: 123, notification: { request: { identifier: 'a' } } }), null, 'el texto tiene que ser texto');
});

test('leerRespuesta: si el aviso no trae pantalla, queda vacía (después no se manda a ningún lado)', () => {
  const c = carga();
  delete c.notification.request.content.data.ruta;
  assert.equal(leerRespuesta(c).ruta, '');
});

test('esRespuestaDeAviso: solo el botón «Responder» (para no abrir el chat cuando se tocó el botón)', () => {
  assert.equal(esRespuestaDeAviso(carga()), true);
  assert.equal(esRespuestaDeAviso(carga({ texto: '' })), true, 'aunque venga vacía, igual no debe abrir nada');
  assert.equal(esRespuestaDeAviso(carga({ accion: 'expo.modules.notifications.actions.DEFAULT' })), false);
  assert.equal(esRespuestaDeAviso(null), false);
  assert.equal(esRespuestaDeAviso('responder'), false);
});

test('destinoDeRespuesta: al comerciante le avisan con la conversación; al cliente, con el negocio', () => {
  assert.deepEqual(destinoDeRespuesta(`/chat-cliente/${CONV}`), { tipo: 'conversacion', id: CONV });
  assert.deepEqual(destinoDeRespuesta(`/chat-cliente/${CONV.toUpperCase()}`), { tipo: 'conversacion', id: CONV }, 'se normaliza a minúsculas');
  assert.deepEqual(destinoDeRespuesta('/chat-negocio/abarrotes-david'), { tipo: 'negocio', id: 'abarrotes-david' });
  assert.deepEqual(destinoDeRespuesta('/chat-negocio/n_123-AB'), { tipo: 'negocio', id: 'n_123-AB' });
});

test('destinoDeRespuesta: solo chats, nada raro', () => {
  for (const raro of ['', '/', '/pedido/abc', '/negocio/abc', '/chat-cliente/no-es-uuid', '/chat-cliente/', '/chat-negocio/', '/chat-negocio/a/b', `/chat-cliente/${CONV}/x`, 'https://malo.example/chat-negocio/a', '/chat-negocio/a b', `/chat-negocio/${'a'.repeat(81)}`]) {
    assert.equal(destinoDeRespuesta(raro), null, `«${raro}»`);
  }
});

/* ───────── mandar la respuesta ───────── */

/** Los pasos de mentira: anotan qué se hizo y en qué orden. */
function pasosFalsos(cambios = {}) {
  const hecho = [];
  const atendidos = new Set();
  const pasos = {
    hecho,
    async usuario() {
      hecho.push('usuario');
      return YO;
    },
    async conversacionConNegocio(negocio, usuario) {
      hecho.push(`conv:${negocio}:${usuario}`);
      return CONV;
    },
    async guardar(conversacion, usuario, texto) {
      hecho.push(`guardar:${conversacion}:${usuario}:${texto}`);
      return MENSAJE_NUEVO;
    },
    avisarAlOtro(mensaje) {
      hecho.push(`avisar:${mensaje}`);
    },
    async yaAtendido(aviso) {
      hecho.push(`atendido?:${aviso}`);
      if (atendidos.has(aviso)) return true;
      atendidos.add(aviso);
      return false;
    },
    async quitarAviso(aviso) {
      hecho.push(`quitar:${aviso}`);
    },
    async mostrarAviso(titulo, cuerpo, ruta) {
      hecho.push(`mostrar:${titulo}|${cuerpo}|${ruta}`);
    },
    ...cambios,
  };
  return pasos;
}

test('el comerciante contesta: se guarda en la conversación del aviso, se avisa al cliente y se quita el aviso', async () => {
  const p = pasosFalsos();
  const r = await enviarRespuesta(p, leerRespuesta(carga({ texto: 'Mañana a las 9' })));
  assert.equal(r, 'enviada');
  assert.deepEqual(p.hecho, [
    'atendido?:0:1700000000000%abc',
    'usuario',
    `guardar:${CONV}:${YO}:Mañana a las 9`,
    `avisar:${MENSAJE_NUEVO}`,
    'quitar:0:1700000000000%abc',
  ]);
});

test('el cliente contesta: primero se busca su conversación con ese negocio y luego se guarda', async () => {
  const p = pasosFalsos();
  const r = await enviarRespuesta(p, leerRespuesta(carga({ ruta: '/chat-negocio/abarrotes-david', texto: 'Quiero 2 kilos' })));
  assert.equal(r, 'enviada');
  assert.deepEqual(p.hecho, [
    'atendido?:0:1700000000000%abc',
    'usuario',
    `conv:abarrotes-david:${YO}`,
    `guardar:${CONV}:${YO}:Quiero 2 kilos`,
    `avisar:${MENSAJE_NUEVO}`,
    'quitar:0:1700000000000%abc',
  ]);
});

test('no se manda dos veces lo mismo (Android puede avisar dos veces: con la app abierta y con la tarea)', async () => {
  const p = pasosFalsos();
  const r = leerRespuesta(carga());
  assert.equal(await enviarRespuesta(p, r), 'enviada');
  assert.equal(await enviarRespuesta(p, r), 'repetida');
  assert.equal(p.hecho.filter((x) => x.startsWith('guardar:')).length, 1);
  assert.equal(p.hecho.filter((x) => x.startsWith('avisar:')).length, 1);
});

test('dos respuestas a la vez al mismo aviso: solo sale una', async () => {
  const p = pasosFalsos();
  const r = leerRespuesta(carga());
  const resultados = await Promise.all([enviarRespuesta(p, r), enviarRespuesta(p, r)]);
  assert.deepEqual(resultados.sort(), ['enviada', 'repetida']);
  assert.equal(p.hecho.filter((x) => x.startsWith('guardar:')).length, 1);
});

test('dos avisos distintos son dos respuestas distintas', async () => {
  const p = pasosFalsos();
  assert.equal(await enviarRespuesta(p, leerRespuesta(carga({ aviso: 'a1', texto: 'uno' }))), 'enviada');
  assert.equal(await enviarRespuesta(p, leerRespuesta(carga({ aviso: 'a2', texto: 'dos' }))), 'enviada');
  assert.equal(p.hecho.filter((x) => x.startsWith('guardar:')).length, 2);
});

test('sin sesión: no se guarda nada y la persona recibe un aviso que lo explica (y abre el chat)', async () => {
  const p = pasosFalsos({ async usuario() { return null; } });
  const r = await enviarRespuesta(p, leerRespuesta(carga()));
  assert.equal(r, 'sin_sesion');
  assert.ok(!p.hecho.some((x) => x.startsWith('guardar:')));
  assert.ok(!p.hecho.some((x) => x.startsWith('avisar:')));
  assert.ok(p.hecho.includes('quitar:0:1700000000000%abc'));
  assert.ok(p.hecho.includes(`mostrar:${TEXTO_DEL_FALLO.titulo}|${TEXTO_DEL_FALLO.sinSesion}|/chat-cliente/${CONV}`));
});

test('el cliente no tiene conversación con ese negocio: no se inventa una, se avisa', async () => {
  const p = pasosFalsos({ async conversacionConNegocio() { return null; } });
  const r = await enviarRespuesta(p, leerRespuesta(carga({ ruta: '/chat-negocio/abarrotes-david' })));
  assert.equal(r, 'sin_chat');
  assert.ok(!p.hecho.some((x) => x.startsWith('guardar:')));
  assert.ok(p.hecho.some((x) => x.startsWith(`mostrar:${TEXTO_DEL_FALLO.titulo}|`) && x.endsWith('|/chat-negocio/abarrotes-david')));
});

test('la base de datos no aceptó el mensaje (por ejemplo, otra cuenta o límite): no se avisa a nadie y la persona lo sabe', async () => {
  const p = pasosFalsos({ async guardar() { return null; } });
  const r = await enviarRespuesta(p, leerRespuesta(carga()));
  assert.equal(r, 'no_se_pudo');
  assert.ok(!p.hecho.some((x) => x.startsWith('avisar:')), 'no se avisa de un mensaje que no existe');
  assert.ok(p.hecho.includes('quitar:0:1700000000000%abc'));
  assert.ok(p.hecho.some((x) => x.startsWith(`mostrar:${TEXTO_DEL_FALLO.titulo}|${TEXTO_DEL_FALLO.cuerpo}|`)));
});

test('si algo truena a medias (sin internet), no se cae nada y la persona recibe el aviso de que no salió', async () => {
  const p = pasosFalsos({ async guardar() { throw new Error('Network request failed'); } });
  assert.equal(await enviarRespuesta(p, leerRespuesta(carga())), 'no_se_pudo');
  assert.ok(p.hecho.some((x) => x.startsWith('mostrar:')));
  assert.ok(!p.hecho.some((x) => x.startsWith('avisar:')));
});

test('si hasta quitar el aviso o mostrar el fallo truena, igual termina sin lanzar error', async () => {
  const p = pasosFalsos({
    async guardar() { return null; },
    async quitarAviso() { throw new Error('no se pudo'); },
    async mostrarAviso() { throw new Error('no se pudo'); },
  });
  assert.equal(await enviarRespuesta(p, leerRespuesta(carga())), 'no_se_pudo');
});

test('si avisar al otro teléfono es lo único que falla, el mensaje ya quedó guardado y se da por enviado', async () => {
  const p = pasosFalsos({ avisarAlOtro() { /* nunca lanza: va en segundo plano */ } });
  assert.equal(await enviarRespuesta(p, leerRespuesta(carga())), 'enviada');
});

test('un mensaje de más de 2000 letras no se manda recortado: se avisa para que lo acorte en el chat', async () => {
  const p = pasosFalsos();
  const r = await enviarRespuesta(p, leerRespuesta(carga({ texto: 'a'.repeat(MAX_MENSAJE + 1) })));
  assert.equal(r, 'muy_larga');
  assert.ok(!p.hecho.some((x) => x.startsWith('guardar:')));
  const justo = await enviarRespuesta(pasosFalsos(), leerRespuesta(carga({ texto: 'a'.repeat(MAX_MENSAJE), aviso: 'otro' })));
  assert.equal(justo, 'enviada', 'exactamente 2000 sí cabe');
});

test('un aviso sin chat conocido (ruta rara) no escribe en ningún lado', async () => {
  const p = pasosFalsos();
  const r = await enviarRespuesta(p, leerRespuesta(carga({ ruta: '/pedido/abc' })));
  assert.equal(r, 'sin_chat');
  assert.ok(!p.hecho.some((x) => x.startsWith('guardar:') || x.startsWith('usuario')));
  assert.ok(p.hecho.some((x) => x.startsWith('mostrar:') && x.endsWith('|/')), 'el aviso del fallo abre el inicio, no una ruta rara');
});

test('la respuesta al aviso de PRUEBA no escribe en ningún chat: solo contesta «¡Funciona!» con lo que se escribió', async () => {
  const p = pasosFalsos();
  const r = await enviarRespuesta(p, leerRespuesta(carga({ tipo: 'prueba', ruta: '/', texto: 'hola Boti' })));
  assert.equal(r, 'prueba');
  assert.ok(!p.hecho.some((x) => x.startsWith('guardar:') || x.startsWith('avisar:') || x === 'usuario'));
  assert.ok(p.hecho.includes('quitar:0:1700000000000%abc'));
  const aviso = p.hecho.find((x) => x.startsWith('mostrar:'));
  assert.ok(aviso.startsWith('mostrar:¡Funciona!|') && aviso.includes('«hola Boti»') && aviso.endsWith('|/'), aviso);
  // y tampoco se repite
  assert.equal(await enviarRespuesta(p, leerRespuesta(carga({ tipo: 'prueba', ruta: '/', texto: 'hola Boti' }))), 'repetida');
});

/* ───────── que todo esté conectado ───────── */

const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');

test('el primer archivo que corre define la tarea ANTES de arrancar la app, y package.json lo usa', () => {
  const paquete = JSON.parse(leer('package.json'));
  assert.equal(paquete.main, 'index.js');
  const entrada = leer('index.js');
  const tarea = entrada.indexOf("'./src/lib/tareaDeAvisos'");
  const app = entrada.indexOf("'expo-router/entry'");
  assert.ok(tarea >= 0 && app > tarea, 'la tarea se importa antes que expo-router/entry');
  assert.ok(paquete.dependencies['expo-task-manager'], 'expo-task-manager está instalado');
  assert.ok(existsSync(new URL('../src/lib/tareaDeAvisos.web.ts', import.meta.url)), 'la web tiene su archivo vacío (no usa tareas)');
});

test('la tarea atiende solo «Responder» con el nombre de tarea que la app registra', () => {
  const tarea = leer('src/lib/tareaDeAvisos.ts');
  assert.match(tarea, /defineTask\(TAREA_DE_AVISOS/);
  assert.match(tarea, /responderDesdeAviso\(data\)/);
  const avisos = leer('src/lib/avisosTelefono.ts');
  assert.match(avisos, /registerTaskAsync\(TAREA_DE_AVISOS\)/);
  assert.equal(TAREA_DE_AVISOS, 'mercaboot-respuesta-de-aviso');
});

test('la app registra el botón «Responder» con cuadro de texto, sin abrir la app, y con la app abierta no abre el chat al tocarlo', () => {
  const avisos = leer('src/lib/avisosTelefono.ts');
  assert.match(avisos, /setNotificationCategoryAsync\(CATEGORIA_MENSAJE/);
  assert.match(avisos, /identifier: ACCION_RESPONDER/);
  assert.match(avisos, /textInput: \{/);
  assert.match(avisos, /opensAppToForeground: false/);
  // al tocar el botón se manda la respuesta y NO se navega
  const trozo = avisos.slice(avisos.indexOf('function abrirDesde'));
  assert.ok(trozo.indexOf('esRespuestaDeAviso(respuesta)') < trozo.indexOf('router.push'), 'primero se revisa si fue «Responder»');
  assert.match(trozo, /void responderDesdeAviso\(respuesta\);\s*return;/);
});

test('el servidor y la app usan el mismo nombre para el grupo de botones', () => {
  const servidor = leer('supabase/functions/enviar-notificacion/logica.ts');
  assert.match(servidor, new RegExp(`CATEGORIA_DE_MENSAJE = '${CATEGORIA_MENSAJE}'`));
});

test('lo que corre con la app cerrada es liviano: no importa pantallas ni expo-router', () => {
  for (const archivo of ['src/lib/responderAviso.ts', 'src/lib/tareaDeAvisos.ts', 'src/lib/respuestaLogica.ts']) {
    const t = leer(archivo);
    assert.doesNotMatch(t, /from 'expo-router'/, archivo);
    assert.doesNotMatch(t, /from '\.\.\/ui\//, archivo);
    assert.doesNotMatch(t, /from '\.\.\/store'/, archivo);
    assert.doesNotMatch(t, /from '\.\/avisosTelefono'/, archivo);
  }
});

test('la respuesta se guarda con la sesión de la persona (nunca con una llave de servidor) y solo escribe en «mensajes»', () => {
  const t = leer('src/lib/responderAviso.ts');
  assert.match(t, /supabase\.auth\.getSession\(\)/);
  assert.match(t, /from\('mensajes'\)\.insert\(/);
  assert.doesNotMatch(t, /service_role|SERVICE_ROLE|secret/i);
  assert.match(t, /enviar-notificacion/, 'también se avisa al teléfono de la otra persona');
});
