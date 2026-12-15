/*
 * Mercaboot · service worker mínimo (versión web).
 * Solo sirve para dos cosas: mostrar avisos del navegador (los celulares no dejan hacerlo sin él) y, al tocar un aviso, abrir la
 * pantalla correcta de la app. NO guarda nada en caché ni toca las peticiones: la app se carga siempre desde internet.
 * Autor: José David Pérez Miguel
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (evento) => evento.waitUntil(self.clients.claim()));

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const datos = evento.notification.data;
  const ruta = datos && typeof datos.ruta === 'string' && datos.ruta.charAt(0) === '/' ? datos.ruta : '/';
  // La raíz de la app: la carpeta donde está este archivo (por ejemplo https://usuario.github.io/MercaBoot/)
  const raiz = new URL('./', self.location.href).href;
  evento.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
      for (const v of ventanas) {
        if (v.url.indexOf(raiz) === 0) {
          v.postMessage({ tipo: 'abrir-aviso', ruta });
          return v.focus();
        }
      }
      return self.clients.openWindow(raiz + ruta.replace(/^\//, ''));
    }),
  );
});
