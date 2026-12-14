# Entrar con Google — lo que tienes que activar tú

> **Dónde funciona:** el botón «Continuar con Google» sale en la app de **Android** y también en la **versión web** (computadora e iPhone;
> ver [IPHONE-Y-COMPUTADORA.md](IPHONE-Y-COMPUTADORA.md)). Para la web hay que agregar una dirección más en el paso 4.

Autor: José David Pérez Miguel

> **Estado al 12 de diciembre de 2026:** los 4 pasos de abajo **ya están hechos** para el proyecto actual, incluida la publicación
> de la app (el punto 2.6). Cualquier persona puede entrar con su cuenta de Google.
> - Google Cloud: proyecto **Mercaboot**, pantalla de consentimiento **Externa** y **«En producción»**, con la información de la marca
>   completa (página principal `https://perezmigueljosedavid-eng.github.io/MercaBoot/`, política de privacidad
>   `https://perezmigueljosedavid-eng.github.io/mercaboot-legal/privacidad.html` y dominio autorizado `supabase.co`) y la llave
>   «Mercaboot web» (tipo Aplicación web) con la dirección de regreso de Supabase.
> - Supabase («MercaBoot»): Google **encendido** (`/auth/v1/settings` responde `google: true`), «Site URL» = la página publicada y
>   las 3 direcciones de regreso permitidas (la web, `http://localhost:8081/` y `mercaboot://entrada-google`).
> - El **secreto** de la llave vive solo en Supabase: no está en el código ni en GitHub.
> - **Android (APK n.º 11 en adelante):** al elegir la cuenta, Google regresa a la app con la dirección `mercaboot://entrada-google`. Esa
>   dirección **no es una pantalla**: la lee el botón. Antes el enrutador de la app intentaba abrirla como pantalla y a los pocos
>   segundos salía **«No encontramos esa página»** con una lupa verde. Ahora `src/app/+native-intent.ts` la ignora y el botón dice
>   «Entrando…» mientras termina de entrar. Si todavía ves esa lupa verde después de elegir tu cuenta, tu teléfono tiene un APK
>   anterior al n.º 11: instala el nuevo encima.
>
> Lo demás de esta guía queda por si algún día hay que repetirlo (por ejemplo, con otro proyecto de Supabase).

La app ya trae el botón **«Continuar con Google»** (al crear cuenta, para cliente o comerciante, y al iniciar sesión).
Pero Google pide que **tú** crees una «llave» para Mercaboot, y esa llave no la puedo crear ni poner yo: es tuya.
Son 4 pasos y se hacen una sola vez. Mientras no los hagas, el botón avisa «Entrar con Google todavía no está activado» y
las personas pueden entrar con su correo y contraseña como siempre (nada se rompe).

> **Si ves una pantalla blanca con `Unsupported provider: provider is not enabled`:** significa justo eso, que el paso 4 todavía no se
> hizo (Google no está encendido en Supabase). No es un error de la app. La versión nueva ya no te manda a esa pantalla: avisa con
> palabras sencillas y te deja entrar con tu correo.

## Paso 1 · Crear el proyecto en Google

1. Entra a <https://console.cloud.google.com> con tu cuenta de Google.
2. Arriba, toca el selector de proyectos → **Proyecto nuevo** → nombre **Mercaboot** → **Crear**.

## Paso 2 · Pantalla de consentimiento (lo que ve la gente al entrar)

1. Menú ☰ → **APIs y servicios** → **Pantalla de consentimiento de OAuth** (o «Google Auth Platform»).
2. Tipo de usuario: **Externo**.
3. Nombre de la app: **Mercaboot**. Correo de asistencia: el tuyo. Correo del desarrollador: el tuyo.
4. Dominios autorizados: agrega **supabase.co**.
5. Permisos (scopes): deja solo los básicos: `openid`, `email` y `profile`. No agregues más.
6. **Publicar la app** (botón «Publicar» / «Pasar a producción»). Si la dejas en «Prueba», solo podrán entrar las personas que
   agregues a mano como usuarios de prueba.

## Paso 3 · Crear la llave (ID de cliente)

1. **APIs y servicios** → **Credenciales** → **Crear credenciales** → **ID de cliente de OAuth**.
2. Tipo de aplicación: **Aplicación web**. Nombre: **Mercaboot (Supabase)**.
3. En **URI de redireccionamiento autorizados** agrega EXACTAMENTE esto:

   ```
   https://osvcnthsulwjyisfhsny.supabase.co/auth/v1/callback
   ```

4. **Crear**. Te da dos cosas: el **ID de cliente** y el **Secreto de cliente**. Cópialos (el secreto es como una contraseña: no
   lo compartas ni lo pegues en chats ni en el código).

## Paso 4 · Encender Google en Supabase

1. Abre <https://supabase.com/dashboard> → tu proyecto de Mercaboot.
2. **Authentication** → **Sign In / Providers** → **Google** → actívalo.
3. Pega el **ID de cliente** y el **Secreto de cliente** → **Save**.
4. **Authentication** → **URL Configuration** → **Redirect URLs** → **Add URL** y agrega:

   ```
   mercaboot://entrada-google
   ```

   Sin esta dirección, Google entra pero no regresa a la app.

5. En esa misma lista agrega las direcciones de la **versión web** (cada una en su propia línea):

   ```
   https://perezmigueljosedavid-eng.github.io/MercaBoot/
   http://localhost:8081/
   ```

   La primera es la página publicada; la segunda sirve cuando corres la web en tu computadora con `npm run web`. Si la probaste desde
   otra dirección (por ejemplo `http://localhost:3000/` con `npx serve`), agrégala igual. En el paso 3 **no** cambia nada: Google solo
   regresa a Supabase, y Supabase es el que regresa a la web.

   Si solo te interesa el teléfono, puedes saltarte este punto 5.

## Cómo probar que quedó (web)

Abre la página (o `npm run web`), toca **Crear cuenta** → cliente o comerciante → **Continuar con Google**. La página se va a Google,
eliges tu cuenta y regresa sola a Mercaboot con la sesión iniciada. Si te regresa pero sigues sin sesión, casi siempre es que falta
agregar esa dirección exacta (con la diagonal `/` del final) en **Redirect URLs** del paso 4.

## Cómo probar que quedó (Android)

Instala la APK nueva (la más reciente de la página de Releases, con etiqueta como `v21`), toca **Crear cuenta** → elige cliente o comerciante →
**Continuar con Google**. Debe abrirse la pantalla de Google, elegir tu cuenta y regresar a Mercaboot ya con la sesión iniciada.

## Cosas que conviene saber

- **Comerciante:** después de entrar con Google, la app lo lleva a «Abre tu negocio» para registrar el negocio (nombre, giro,
  ubicación). Un cliente puede abrir su negocio después desde su perfil.
- **Si ya tenía cuenta con el mismo correo** (de las de correo y contraseña), Google se junta con esa misma cuenta: conserva sus
  favoritos, chats y negocio.
- **Teléfono:** Google no entrega el teléfono; si alguien lo quiere en su perfil, lo escribe después.
- **Nombre:** el perfil se crea con el nombre de la cuenta de Google (esa regla ya está aplicada en la base de datos).
- **Para quitar Google** solo apaga el proveedor en Supabase (Authentication → Providers → Google). Las cuentas que ya entraron
  con Google siguen existiendo.
- La app pide a Google solo el nombre y el correo. Nunca recibe la contraseña de Google de nadie.
