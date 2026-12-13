/**
 * Pruebas de la versión web: entrar con Google (la página se va a Google y regresa) y los avisos del navegador.
 * Se corren con:  npm test   (Node 22.18 o más nuevo).
 * Autor: José David Pérez Miguel
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';

register('./ayuda/extension-ts.mjs', import.meta.url);
const G = await import('../src/lib/retornoGoogle.ts');
const A = await import('../src/lib/avisosWebLogica.ts');

const leer = (r) => readFileSync(new URL('../' + r, import.meta.url), 'utf8');
const URL_PUBLICA = 'https://perezmigueljosedavid-eng.github.io/MercaBoot';

/* ───────── Google en la web ───────── */

test('raizParaRegreso: en la página publicada regresa a su raíz; en cualquier otro sitio, a la raíz de ese sitio', () => {
  assert.equal(G.raizParaRegreso('https://perezmigueljosedavid-eng.github.io', URL_PUBLICA), 'https://perezmigueljosedavid-eng.github.io/MercaBoot/');
  assert.equal(G.raizParaRegreso('https://perezmigueljosedavid-eng.github.io', URL_PUBLICA + '/'), 'https://perezmigueljosedavid-eng.github.io/MercaBoot/');
  assert.equal(G.raizParaRegreso('http://localhost:8081', URL_PUBLICA), 'http://localhost:8081/');
  assert.equal(G.raizParaRegreso('http://127.0.0.1:3000/', URL_PUBLICA), 'http://127.0.0.1:3000/');
  assert.equal(G.raizParaRegreso('https://otro.example', 'esto no es una dirección'), 'https://otro.example/');
});

test('googleActivadoSegun: lee en los ajustes de Supabase si Google está encendido, y si no se sabe devuelve null', () => {
  assert.equal(G.googleActivadoSegun({ external: { google: true, email: true } }), true);
  assert.equal(G.googleActivadoSegun({ external: { google: false, email: true } }), false);
  for (const raro of [null, undefined, 'texto', 5, {}, { external: null }, { external: {} }, { external: { google: 'si' } }]) {
    assert.equal(G.googleActivadoSegun(raro), null, JSON.stringify(raro));
  }
});

test('la entrada con Google pregunta si está activado ANTES de mandar a la persona a Google (en web y en Android)', () => {
  const g = leer('src/lib/google.ts');
  assert.match(g, /async function googleEstaActivado\(\)/);
  assert.match(g, /\/auth\/v1\/settings/);
  const web = g.slice(g.indexOf('async function irAGoogleWeb'), g.indexOf('export async function completarEntradaGoogleWeb'));
  assert.ok(web.indexOf('googleEstaActivado()') !== -1 && web.indexOf('googleEstaActivado()') < web.indexOf('signInWithOAuth'), 'web: primero se pregunta');
  const movil = g.slice(g.indexOf('export async function pedirSesionDeGoogle'));
  assert.ok(movil.indexOf('googleEstaActivado()') !== -1 && movil.indexOf('googleEstaActivado()') < movil.indexOf('signInWithOAuth'), 'Android: primero se pregunta');
});

test('la marca de «salí a Google» dura poco y solo trae lo necesario', () => {
  const t0 = 1_000_000_000_000;
  const marca = G.armarMarcaGoogleWeb('comerciante', t0);
  assert.deepEqual(G.leerMarcaGoogleWeb(marca, t0 + 60_000), { rol: 'comerciante', en: t0 });
  assert.equal(G.leerMarcaGoogleWeb(marca, t0 + G.VIDA_DE_LA_MARCA_MS + 1), null, 'caducada');
  assert.equal(G.leerMarcaGoogleWeb(marca, t0 - 10 * 60_000), null, 'de «el futuro»: no se acepta');
  assert.equal(G.leerMarcaGoogleWeb(null), null);
  assert.equal(G.leerMarcaGoogleWeb('esto no es json'), null);
  assert.equal(G.leerMarcaGoogleWeb('{"rol":"admin"}'), null);
  assert.equal(G.leerMarcaGoogleWeb(G.armarMarcaGoogleWeb('admin', t0), t0)?.rol, null, 'un rol raro se ignora');
});

test('almacenSoloVerificador guarda el secreto del flujo PKCE y nunca la sesión', () => {
  const datos = new Map();
  const base = { getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => void datos.set(k, v), removeItem: (k) => void datos.delete(k) };
  const a = G.almacenSoloVerificador(base);
  a.setItem('mercaboot-entrada-google-code-verifier', 'secreto');
  a.setItem('mercaboot-entrada-google', '{"access_token":"AAA","refresh_token":"BBB"}');
  a.setItem('mercaboot-entrada-google-user', '{"id":"x"}');
  assert.equal(a.getItem('mercaboot-entrada-google-code-verifier'), 'secreto');
  assert.equal(a.getItem('mercaboot-entrada-google'), null);
  assert.deepEqual([...datos.keys()], ['mercaboot-entrada-google-code-verifier']);
  a.removeItem('mercaboot-entrada-google-code-verifier');
  assert.equal(datos.size, 0);
});

test('Google en la web: la página se va a Google, regresa a la raíz y la sesión se arma con PKCE', () => {
  const g = leer('src/lib/google.ts');
  assert.ok(!/GOOGLE_DISPONIBLE/.test(g), 'ya no se esconde el botón en la web');
  assert.match(g, /window\.location\.assign\(data\.url\)/);
  assert.match(g, /raizParaRegreso\(window\.location\.origin, URL_WEB\)/);
  assert.match(g, /almacenSoloVerificador\(window\.sessionStorage\)/, 'el secreto vive solo en esta pestaña');
  assert.match(g, /history\.replaceState\(null, '', window\.location\.pathname\)/, 'se limpia el código de la dirección');
  assert.match(g, /leerMarcaGoogleWeb/, 'sin la marca, un «?code=» puesto a mano se ignora');
  const marca = g.indexOf('removeItem(MARCA_GOOGLE_WEB)');
  assert.ok(marca > 0 && marca < g.indexOf('exchangeCodeForSession(lectura.codigo)'), 'la marca y el código se borran ANTES de usarlos (no se usan dos veces)');
  for (const f of ['src/ui/BotonGoogle.tsx', 'src/app/tipo-cuenta.tsx', 'src/app/iniciar-sesion.tsx']) assert.ok(!/GOOGLE_DISPONIBLE/.test(leer(f)), f);
  assert.match(leer('src/ui/BotonGoogle.tsx'), /entrarConGoogle\(rol[,)]/);
  assert.match(leer('src/ui/RetornoGoogleWeb.tsx'), /completarEntradaGoogleWeb/);
  assert.match(leer('src/app/_layout.tsx'), /<RetornoGoogleWeb \/>/);
  assert.match(leer('docs/GOOGLE.md'), /github\.io\/MercaBoot\//, 'la guía pide agregar la dirección de la web en Supabase');
});

/* ───────── avisos del navegador ───────── */

const NEGOCIOS = [
  { id: 'n1', nombre: 'Pollería Lupita', duenoId: 'dueno1' },
  { id: 'n2', nombre: 'Tortillería', duenoId: 'otro' },
  { id: 'n3', nombre: 'Del directorio' },
];
const vacia = { conversaciones: [], avisos: [], negocios: NEGOCIOS, favoritos: [] };
const DESDE = 1_000_000;
const conv = (o) => ({ id: 'c1', negocioId: 'n1', clienteId: 'cli1', clienteNombre: 'Ana', ...o });

test('la primera lectura nunca avisa (lo que ya estaba, ya estaba)', () => {
  const ahora = { ...vacia, conversaciones: [conv({ ultimoAutor: 'cli1', ultimoTexto: 'Hola', ultimoEn: DESDE + 5 })] };
  assert.deepEqual(A.calcularAvisosWeb(null, ahora, 'dueno1', DESDE), []);
});

test('el comerciante recibe aviso cuando un cliente le escribe, y se abre el chat de ese cliente', () => {
  const antes = { ...vacia, conversaciones: [conv({ ultimoAutor: 'dueno1', ultimoTexto: 'Buenas', ultimoEn: DESDE + 1 })] };
  const ahora = { ...vacia, conversaciones: [conv({ ultimoAutor: 'cli1', ultimoTexto: '¿Tienes pollo?', ultimoEn: DESDE + 9 })] };
  const r = A.calcularAvisosWeb(antes, ahora, 'dueno1', DESDE);
  assert.equal(r.length, 1);
  assert.deepEqual({ ...r[0], clave: undefined }, { clave: undefined, tipo: 'mensaje', titulo: 'Ana', cuerpo: '¿Tienes pollo?', ruta: '/chat-cliente/c1' });
});

test('el cliente recibe aviso cuando la tienda contesta, y se abre el chat con esa tienda', () => {
  const antes = { ...vacia, conversaciones: [conv({ ultimoAutor: 'cli1', ultimoTexto: 'Hola', ultimoEn: DESDE + 1 })] };
  const ahora = { ...vacia, conversaciones: [conv({ ultimoAutor: 'dueno1', ultimoTexto: 'Sí hay', ultimoEn: DESDE + 9 })] };
  const r = A.calcularAvisosWeb(antes, ahora, 'cli1', DESDE);
  assert.equal(r.length, 1);
  assert.equal(r[0].titulo, 'Pollería Lupita');
  assert.equal(r[0].ruta, '/chat-negocio/n1');
});

test('no avisa de lo que escribió la propia persona, ni de lo viejo, ni de lo que no cambió', () => {
  const c = conv({ ultimoAutor: 'cli1', ultimoTexto: 'Hola', ultimoEn: DESDE + 9 });
  const base = { ...vacia, conversaciones: [c] };
  assert.deepEqual(A.calcularAvisosWeb(base, base, 'dueno1', DESDE), [], 'sin cambios');
  const propio = { ...vacia, conversaciones: [{ ...c, ultimoAutor: 'dueno1', ultimoEn: DESDE + 20 }] };
  assert.deepEqual(A.calcularAvisosWeb(base, propio, 'dueno1', DESDE), [], 'lo escribió ella misma');
  const vieja = { ...vacia, conversaciones: [conv({ ultimoAutor: 'cli1', ultimoTexto: 'de hace días', ultimoEn: DESDE - 99_999 })] };
  assert.deepEqual(A.calcularAvisosWeb(vacia, vieja, 'dueno1', DESDE), [], 'los datos llegaron tarde pero son anteriores a abrir la app');
  const ajena = { ...vacia, conversaciones: [conv({ id: 'c9', negocioId: 'n2', clienteId: 'x', ultimoAutor: 'x', ultimoTexto: 'hola', ultimoEn: DESDE + 5 })] };
  assert.deepEqual(A.calcularAvisosWeb(vacia, ajena, 'dueno1', DESDE), [], 'una conversación que no es de esta cuenta');
});

test('una conversación nueva con un mensaje nuevo sí avisa', () => {
  const ahora = { ...vacia, conversaciones: [conv({ ultimoAutor: 'cli1', ultimoTexto: 'Hola', ultimoEn: DESDE + 5 })] };
  assert.equal(A.calcularAvisosWeb(vacia, ahora, 'dueno1', DESDE).length, 1);
});

test('los mensajes que hablan de un pedido cuentan como «pedidos» y el texto largo se recorta', () => {
  assert.equal(A.hablaDeUnPedido('Pedido P-3F9A2 nuevo'), true);
  assert.equal(A.hablaDeUnPedido('Tu pedido está listo para recoger'), true);
  assert.equal(A.hablaDeUnPedido('¿A qué hora abren?'), false);
  const largo = 'palabra '.repeat(60);
  const antes = { ...vacia, conversaciones: [conv({ ultimoAutor: 'dueno1', ultimoTexto: 'x', ultimoEn: DESDE + 1 })] };
  const ahora = { ...vacia, conversaciones: [conv({ ultimoAutor: 'cli1', ultimoTexto: largo, ultimoEn: DESDE + 9 })] };
  const [a] = A.calcularAvisosWeb(antes, ahora, 'dueno1', DESDE);
  assert.ok(a.cuerpo.length <= 140 && a.cuerpo.endsWith('…'));
});

test('avisos de tiendas: solo las que sigue, nuevos, vigentes y que no son de la propia persona', () => {
  const aviso = (o) => ({ id: 'a1', negocioId: 'n2', texto: '2x1 en tortillas', fecha: DESDE + 10, ...o });
  const antes = { ...vacia, favoritos: ['n2', 'n1'] };
  const ok = A.calcularAvisosWeb(antes, { ...antes, avisos: [aviso()] }, 'cli1', DESDE);
  assert.deepEqual({ ...ok[0], clave: undefined }, { clave: undefined, tipo: 'aviso', titulo: 'Tortillería', cuerpo: '2x1 en tortillas', ruta: '/negocio/n2' });
  assert.deepEqual(A.calcularAvisosWeb({ ...antes, favoritos: [] }, { ...antes, favoritos: [], avisos: [aviso()] }, 'cli1', DESDE), [], 'no la sigue');
  assert.deepEqual(A.calcularAvisosWeb(antes, { ...antes, avisos: [aviso({ fecha: DESDE - 3_600_000 })] }, 'cli1', DESDE), [], 'es de hace horas');
  assert.deepEqual(A.calcularAvisosWeb(antes, { ...antes, avisos: [aviso({ hasta: 5 })] }, 'cli1', DESDE, DESDE), [], 'ya venció');
  assert.deepEqual(A.calcularAvisosWeb(antes, { ...antes, avisos: [aviso({ negocioId: 'n1' })] }, 'dueno1', DESDE), [], 'es de su propio negocio');
  const yaEstaba = { ...antes, avisos: [aviso()] };
  assert.deepEqual(A.calcularAvisosWeb(yaEstaba, yaEstaba, 'cli1', DESDE), [], 'ya estaba');
});

test('las opciones de la persona y «no molestar» de noche se respetan (los pedidos sí llegan)', () => {
  const todos = [
    { clave: '1', tipo: 'mensaje', titulo: 't', cuerpo: 'c', ruta: '/' },
    { clave: '2', tipo: 'pedido', titulo: 't', cuerpo: 'c', ruta: '/' },
    { clave: '3', tipo: 'aviso', titulo: 't', cuerpo: 'c', ruta: '/' },
  ];
  const dia = new Date(2026, 11, 11, 15, 0);
  const noche = new Date(2026, 11, 11, 23, 30);
  const madrugada = new Date(2026, 11, 12, 6, 59);
  const todoPrendido = A.PREFERENCIAS_POR_OMISION;
  assert.equal(A.filtrarPorPreferencias(todos, todoPrendido, dia).length, 3);
  assert.deepEqual(A.filtrarPorPreferencias(todos, todoPrendido, noche).map((a) => a.tipo), ['pedido']);
  assert.deepEqual(A.filtrarPorPreferencias(todos, todoPrendido, madrugada).map((a) => a.tipo), ['pedido']);
  assert.equal(A.filtrarPorPreferencias(todos, { ...todoPrendido, silencio: false }, noche).length, 3);
  assert.deepEqual(A.filtrarPorPreferencias(todos, { ...todoPrendido, mensajes: false }, dia).map((a) => a.tipo), ['pedido', 'aviso']);
  assert.deepEqual(A.filtrarPorPreferencias(todos, { ...todoPrendido, pedidos: false, avisos: false }, dia).map((a) => a.tipo), ['mensaje']);
  assert.equal(A.esDeNoche(new Date(2026, 11, 11, 7, 0)), false);
  assert.equal(A.esDeNoche(new Date(2026, 11, 11, 22, 0)), true);
});

test('leerPreferencias: lo raro se ignora y queda todo prendido', () => {
  assert.deepEqual(A.leerPreferencias(null), A.PREFERENCIAS_POR_OMISION);
  assert.deepEqual(A.leerPreferencias({ mensajes: false, pedidos: 'no', avisos: 3 }), { mensajes: false, pedidos: true, avisos: true, silencio: true });
});

test('el service worker solo muestra avisos y abre la pantalla: no toca la red ni guarda nada', () => {
  assert.ok(existsSync('public/sw.js'));
  const sw = leer('public/sw.js');
  assert.match(sw, /notificationclick/);
  assert.ok(!/addEventListener\('fetch'/.test(sw), 'sin «fetch»: no intercepta las peticiones');
  assert.ok(!/caches\./.test(sw), 'no guarda nada en caché');
});

test('los avisos del navegador están conectados: pantalla, permiso con un botón y aviso en vivo', () => {
  const lib = leer('src/lib/avisosTelefono.ts');
  assert.match(lib, /export const avisosSonDelNavegador = esWeb/);
  assert.match(lib, /pedirPermisoWeb\(\)/);
  assert.match(lib, /return esWeb \|\| avisosDisponibles\(\)/, 'desde la web también se le avisa por el servidor a la otra persona (por ejemplo, a su Android)');
  assert.match(leer('src/app/_layout.tsx'), /<AvisosWeb \/>/);
  assert.match(leer('src/ui/AvisosAlTelefono.tsx'), /avisosSonDelNavegador\) return/, 'el navegador no deja pedir el permiso solo');
  const web = leer('src/lib/avisosWeb.ts');
  assert.match(web, /rutaDeAviso\(/, 'un aviso solo abre pantallas de la app');
  assert.match(web, /showNotification/);
  const ui = leer('src/ui/AvisosWeb.tsx');
  assert.match(ui, /preferencias_notificacion/, 'respeta las opciones de la persona');
  assert.match(ui, /paginaALaVista\(\)/);
});
