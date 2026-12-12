# Mercaboot en iPhone y en computadora

Autor: José David Pérez Miguel

Mercaboot está hecho con Expo / React Native: **el mismo código** sirve para Android, para el navegador (computadora y iPhone) y,
con otros pasos y otra cuenta, para la App Store. Esta guía dice **qué se puede hacer hoy, gratis, y qué falta para tener la app
«de verdad» en un iPhone**.

## En resumen

| Dónde | Cómo | Cuesta | Estado |
|---|---|---|---|
| 🖥️ **Computadora** (Windows, Mac, Linux) | Abrir la versión web en Chrome, Edge, Firefox o Safari | Gratis | ✅ La versión web **funciona** (se probó en un navegador). Falta publicar la nueva: ver abajo. |
| 🍎 **iPhone** | Abrir la versión web en **Safari** → Compartir → **Añadir a pantalla de inicio** (queda con su ícono, a pantalla completa) | Gratis | ✅ Igual que la computadora: depende de publicar la versión web nueva. |
| 🍎 **iPhone, app de verdad** (App Store / TestFlight) | Compilar la app para iOS y subirla a Apple | **Cuenta de Apple Developer: unos 99 dólares al año** | ⏳ No se puede hacer sin esa cuenta ni desde esta rama sola: ver más abajo. |
| 🤖 Android | Instalar el APK de [Releases](https://github.com/perezmigueljosedavid-eng/MercaBoot/releases/tag/sin-voz-apk) | Gratis | ✅ Listo. |

## 1. La versión web (computadora y iPhone)

### Dónde está

- **Hoy** en <https://perezmigueljosedavid-eng.github.io/MercaBoot/> está publicada **la versión 4.3** (la anterior). Funciona, pero no
  trae lo nuevo (sin voz, sonidos nuevos, formatos de lista, etc.).
- La versión web **nueva** ya se arma sola en GitHub (ver «Cómo se arma» abajo), pero **no se publica en esa dirección hasta que tú lo
  autorices**, porque reemplazaría la página que hoy abren los enlaces y los QR que ya compartiste.

### En la computadora

1. Abre la dirección de arriba en tu navegador.
2. Crea tu cuenta o inicia sesión **con correo y contraseña**.
3. Si el navegador pregunta por la **ubicación**, permítela (sirve para ver qué tan cerca está cada negocio).

También se puede **instalar como app de escritorio** desde Chrome o Edge: ícono de instalar en la barra de direcciones (o menú ⋮ →
*Instalar Mercaboot*).

### En el iPhone

1. Abre **Safari** (tiene que ser Safari, no Chrome) y entra a la dirección de arriba.
2. Toca **Compartir** (el cuadro con una flecha hacia arriba) → **Añadir a pantalla de inicio** → **Añadir**.
3. Abre **Mercaboot** desde el ícono nuevo. **Inicia sesión dentro de esa app**: la sesión de Safari y la de la app instalada son
   independientes.

### Lo que la versión web **no** hace

- ✅ **«Continuar con Google»** sí funciona en la web: la página se va a Google y regresa sola con la sesión iniciada. **Antes de usarlo**
  hay que agregar la dirección de la página en Supabase (Authentication → URL Configuration → Redirect URLs): mira el paso 4, punto 5, de
  [GOOGLE.md](GOOGLE.md). Sin eso, Google te regresa pero sin sesión.
- ✅ **Avisos del navegador** (Perfil → **Avisos**): mensajes, pedidos y avisos de tus tiendas favoritas, con las mismas opciones que en
  Android. Se prenden con el interruptor de esa pantalla (el navegador pide permiso) y se prueban con **«Mostrarme un aviso de prueba»**.
  **Avisan mientras Mercaboot esté abierta**, aunque sea en otra pestaña o ventana; con el navegador cerrado no llegan (para eso está la
  app de Android). En el **iPhone** funcionan solo con la app añadida a la pantalla de inicio (iOS 16.4 o más nuevo) y abierta desde ahí.
- ✅ Si escribes desde la web, la otra persona sí recibe su aviso en su celular de Android (el servidor lo manda igual).
- ⚠️ El **escáner de códigos de barras y el lector de QR** dependen de la cámara del navegador; en computadora conviene usar la app del
  teléfono para eso.
- ⚠️ Los **sonidos de Boti** solo empiezan después del primer toque en la pantalla (regla de los navegadores).

### Cómo se arma la versión web

- El archivo `.github/workflows/publicar-web.yml` arma la web con `npx expo export --platform web`.
- **Solo armar (sin publicar):** al subir un cambio a `disparador-web.txt`, GitHub la arma y la deja como archivo descargable
  (*Actions → la corrida → Artifacts → `Mercaboot-web`*). Sirve para probarla en tu computadora.
- **Publicar en la dirección pública:** al subir un cambio a `publicar-web.txt`, GitHub la arma y la publica en la rama `gh-pages`
  (la dirección de arriba). **Eso se hace solo cuando tú lo pidas.**

### Correrla desde tu computadora, sin publicar nada

Necesitas [Node.js](https://nodejs.org) 22 o más nuevo y Git:

```bash
git clone https://github.com/perezmigueljosedavid-eng/MercaBoot.git
cd MercaBoot
git checkout version-sin-voz
npm install
npm run web
```

Se abre en <http://localhost:8081>. Para probarla **en tu iPhone por la misma red Wi-Fi**, abre en Safari la dirección que muestra la
terminal (algo como `http://192.168.x.x:8081`).

## 2. La app «de verdad» en el iPhone

Apple **no deja instalar apps fuera de la App Store** a menos que el programador tenga una cuenta de pago. Por eso no existe un
archivo como el APK para iPhone. Las opciones reales son:

| Opción | Qué necesitas | Resultado |
|---|---|---|
| **TestFlight** (probar con tu iPhone y el de quien invites) | Cuenta **Apple Developer (~99 USD/año)** + compilar con *EAS Build* (servicio de Expo, tiene plan gratis con límite) o con una Mac con Xcode | App real instalada desde TestFlight, sin salir en la App Store |
| **App Store** (publicarla) | Lo mismo + ficha de la tienda, capturas, política de privacidad (ya está hecha, ver `docs/play/web`) y revisión de Apple | Cualquiera la descarga |
| **Expo Go** (solo para que tú pruebes) | La app *Expo Go* del iPhone y correr `npm start` en tu computadora, con ambos en la misma red | Sirve para ver cómo se ve, **pero no es instalar la app**: no trae todas las funciones nativas (por ejemplo, los avisos) y puede no abrir si Expo Go todavía no soporta la versión 58 de Expo |

Lo que **ya está listo** para ese día: el identificador de la app para Apple (`com.mercaboot.v2`) está en `app.json` y hay un archivo
`eas.json` con la configuración base. Lo que **falta** es la cuenta de Apple Developer (tuya, con tu identificación y tu pago) y,
con ella, correr la compilación de iOS. Eso **no se puede hacer desde aquí**; cuando tengas la cuenta, se agrega el perfil `ios` a
`eas.json` y se arma.

## 3. Probar el APK en una computadora (emulador)

Si tienes Android Studio: *Device Manager* → crea un teléfono virtual → arrástrale el archivo `Mercaboot.apk`. Es la app de Android
completa (con el botón de Google, la cámara virtual, etc.).
