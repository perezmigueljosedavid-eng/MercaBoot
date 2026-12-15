# Seguridad de Mercaboot

Autor: José David Pérez Miguel · Revisión hecha el 11 de diciembre de 2026 sobre la rama `version-sin-voz`.

Esta es una **revisión del código, de la configuración y de la base de datos**. No es una auditoría externa ni una prueba de
penetración: nadie puede prometer «cero riesgo», pero aquí queda escrito qué se revisó, qué estaba bien, qué se arregló y qué
tienes que hacer tú (porque solo tú tienes esas cuentas).

## Lo primero que tienes que hacer tú

| # | Qué | Por qué | Cómo |
|---|---|---|---|
| 1 | ✅ **Borrar la clave de API que quedó en el historial** | El 14-sep-2026 se subió una clave de API (empieza con `AQ.`) al README de la rama `main` (commit `00d0a22`). Se quitó el texto después (commit `02a001c`), pero seguía visible en el historial público de GitHub. | Hecho el 12-dic-2026: en Google AI Studio se **borraron las 2 llaves de Gemini creadas el 14-sep-2026** (la fecha de ese commit; llevaban 28 días sin usarse). Se dejaron las otras 3 (de nov y dic) porque sí se usan. El texto del historial parece estar cortado y no coincide con ninguna llave de las 5 que había, pero ya no queda ninguna llave de esa fecha. Reescribir el historial no sirve (otras personas ya pudieron copiarlo): lo que deja inútil una llave es borrarla en su origen. Si algún día pegas una llave por error en el repositorio, bórrala en su origen ese mismo día y crea otra. |
| 2 | 🟡 **Activar «contraseñas filtradas» en Supabase** | Impide que alguien use una contraseña que ya apareció en filtraciones públicas. Está apagado. | Supabase → Authentication → Sign In / Providers → Email → *Prevent use of leaked passwords* (puede requerir plan Pro). Ahí mismo sube la **longitud mínima a 8** (la app ya la exige, pero el servidor acepta 6). |
| 3 | ✅ **La llave de Google** para «Continuar con Google» | Ya está creada, puesta en Supabase y la app de Google está publicada (12-dic-2026). | Nada que hacer. Si algún día cambias de proyecto de Supabase, repite los pasos de [GOOGLE.md](GOOGLE.md); el «secreto de cliente» se pega solo en Supabase, nunca en el código ni en un chat. |
| 4 | 🟡 **Poner y guardar bien los 2 secretos del servidor** | `FCM_SERVICE_ACCOUNT` (avisos al teléfono) y `ANTHROPIC_API_KEY` (recetas con IA y foto de la lista de precios) son secretos de verdad. Mientras no los pongas, esas funciones están dormidas y nada se rompe. | Se pegan **solo en Supabase** → Edge Functions → Secrets, nunca en GitHub, en el código ni en un chat (paso a paso en [GUIA-DE-ACTIVACION.md](GUIA-DE-ACTIVACION.md): la llave de IA en el apartado 3 y la de Firebase en el apartado 4). Si alguna vez se pegan en un chat o un documento, bórralos y genera otros. |

## Qué se revisó y cómo salió

### Cuentas, contraseñas y sesiones

- ✅ **La app nunca guarda tu contraseña** (ni en el teléfono ni en registros). La contraseña viaja directo a Supabase, que solo guarda
  una versión cifrada irreversible (hash).
- ✅ La sesión se guarda en el almacenamiento **privado de la app**. Otras apps no pueden leerlo. Además se **apagaron las copias de
  seguridad automáticas de Android** (`allowBackup: false`), que eran otra forma de sacar esos datos del teléfono.
- ✅ **Entrar con Google usa el flujo seguro PKCE**: Google regresa a la app con un código de un solo uso que no sirve sin un secreto que
  solo vive en la memoria de la app. Aunque otra app del teléfono viera la dirección `mercaboot://…`, no podría entrar a la cuenta. La
  app ignora a propósito cualquier dirección que traiga una sesión ya hecha.
- ✅ El enlace de «Olvidé mi contraseña» solo se acepta si es de recuperación (`type=recovery`).
- ✅ Los intentos de adivinar el código para reclamar un negocio están limitados: 5 fallos y se bloquea 5 minutos.
- ✅ Existe **«Eliminar mi cuenta»** dentro de la app (y una página para hacerlo sin la app).

### Base de datos (Supabase)

- ✅ **Las 26 tablas tienen seguridad por filas (RLS)**. Alguien sin sesión **no puede leer ni escribir ninguna tabla**.
- ✅ 13 tablas internas (reportes, límites de uso, dispositivos, etc.) no tienen políticas a propósito: solo se tocan desde funciones
  del servidor. Supabase lo marca como «informativo», no como problema.
- ✅ Todas las funciones que **cambian datos** (apartar un pedido, mandar un mensaje, borrar tu cuenta…) **comprueban quién eres**
  (`auth.uid()`). Las únicas que no lo hacen son de consulta pública (nombre libre, negocios sin dueño) y la que da por vencidos los
  pedidos viejos, que solo aplica reglas de tiempo. Todas tienen su `search_path` fijo. Las funciones auxiliares internas (las que
  empiezan con `_`) **no se pueden llamar desde la app**.
- ✅ Solo 3 funciones se pueden llamar sin sesión, a propósito, porque se usan al registrarse: ver si un nombre está libre, ver los
  negocios del directorio que no tienen dueño y comprobar el código de reclamo (esta última con tope de intentos).
- ✅ Se corrigió la única advertencia de la revisión automática de Supabase: una función sin `search_path` fijo
  (`lista_de_textos_cortos`; migración `v2_endurecer_search_path`, también en `supabase/actualizacion-v2-endurecer.sql`).
- ✅ No hay «buckets» de archivos (el almacenamiento está vacío): los logos y fotos van dentro de la base de datos y esta solo acepta
  imágenes `jpeg`, `png` o `webp` de hasta 200 000 caracteres, así que no hay archivos públicos sueltos ni se pueden subir otros tipos.

### Funciones del servidor (IA y avisos)

- ✅ `receta-ia`, `foto-a-productos`, `asesor-negocio` y `enviar-notificacion` **exigen sesión iniciada** (se comprueba el token de la persona; no basta la
  llave pública de la app).
- ✅ **«Responder» desde el aviso** (solo con la app abierta desde la versión 25) escribe el mensaje con la **sesión de la persona** (nunca con una llave de servidor): la base de datos aplica las mismas reglas de siempre (solo quien es parte del chat puede escribir, bloqueos y límites). Si la sesión ya no existe o algo falla, no se manda y la persona recibe un aviso que lo dice. Cada aviso se atiende una sola vez (no se duplica el envío).
- ✅ Las llaves (`ANTHROPIC_API_KEY`, `FCM_SERVICE_ACCOUNT`) viven **solo como secretos del servidor**. No están en la app ni en el
  código.
- ✅ Hay **límites por persona** (por minuto, hora y día) y un tope diario para todos juntos: nadie puede gastar sin límite tu cuenta de IA.
- ✅ Lo que escribe la persona se **limpia** antes de mandarse a la IA (no se aceptan enlaces, signos raros ni instrucciones) y lo que
  contesta la IA se **revisa** antes de guardarlo o mostrarlo.
- ✅ Los avisos al teléfono los decide la base de datos (función `notif_preparar`: quién recibe y qué texto), no la app, y solo se avisa
  a quien forma parte del chat o del pedido. (Revisé el diseño y el código de la función; no hice pruebas de ataque.)

### Dinero y enlaces

- ✅ **Mercaboot no cobra ni guarda tarjetas.** El pago con tarjeta abre la página del propio proveedor del negocio (Mercado Pago,
  PayPal, Clip…).
- ✅ Los links de pago solo se aceptan si son `https://` con un sitio válido, y antes de abrirlos la app muestra a qué sitio llevan.
- ✅ La app no usa `WebView`, `eval` ni código dinámico. Los enlaces a teléfono y mapas se limpian antes de abrirse.

### Código y secretos

- ✅ **Se buscaron llaves en todo el historial de Git** (todas las ramas): la única llave secreta encontrada es la del punto 1 de arriba.
  Lo demás es la llave **pública** (`anon`) de Supabase en `src/config.ts`, que va dentro de la app por diseño y está protegida por
  las reglas RLS de arriba.
- ✅ `.gitignore` ya bloquea `.env`, `google-services.json`, llaves de firma y cuentas de servicio.
- ✅ Las pruebas automáticas (102 al momento de esta revisión, más las nuevas de documentos) corren en cada subida a GitHub.

### Android

- ✅ Permisos mínimos: cámara (escáner y fotos), ubicación (negocios cercanos) y avisos. El permiso de «dibujar sobre otras apps» se
  bloquea. Un script revisa los permisos del APK en cada compilación.
- ✅ La app solo habla con direcciones `https://` (Supabase); no hay ninguna dirección `http://` en el código. Copias de seguridad apagadas.

## Lo que NO está resuelto (y qué tan grave es)

| Tema | Estado | Qué tan grave |
|---|---|---|
| **11 avisos de `npm audit`** (1 crítico, 1 alto, 9 moderados) | Son de **herramientas de compilación** (Expo CLI, Metro, `cross-spawn`, `ws`, `terser`…), no de lo que va dentro de la app. Dos más (`css-select`, `css-what`) vienen de `react-native-svg` y solo importarían si la app leyera SVG escritos por desconocidos; no lo hace. | Bajo para los usuarios. No se actualizó a la fuerza porque `npm audit fix` cambia ~90 paquetes de golpe y podía romper la compilación justo antes de tus pruebas. Conviene resolverlo al cambiar de versión de Expo. |
| **La sesión no está cifrada dentro del teléfono** | Está en el almacenamiento privado de la app (protegido por Android). Solo la leería alguien con el teléfono «rooteado» o desbloqueado. | Bajo. Se puede subir de nivel más adelante guardándola en el llavero del sistema (`expo-secure-store`). |
| **El enlace de «Olvidé mi contraseña» usa el esquema `mercaboot://`** | Otra app instalada en el mismo teléfono podría registrar el mismo esquema y ver el enlace. | Bajo (requiere que la persona instale una app maliciosa y pida recuperar su contraseña). Se resuelve del todo con enlaces verificados (App Links), que piden un dominio propio. |
| **Versión web** | GitHub Pages no permite poner cabeceras de seguridad (CSP). La entrada con Google en la web usa el mismo flujo PKCE: el secreto de un solo uso vive solo en esa pestaña (`sessionStorage`), el código de la dirección se borra al volver y solo se acepta si la página venía de Google. Los avisos del navegador usan un service worker mínimo (`public/sw.js`) que no guarda nada en caché ni toca las peticiones. | Bajo. |

## Para quien use Mercaboot

- Mercaboot nunca te pide la contraseña de tu tarjeta ni de tu banco. Si un negocio te manda un link de pago, revisa que el sitio sea el
  de su proveedor (la app te lo muestra).
- Usa una contraseña que no uses en otro lado, o entra con tu cuenta de Google.
- Puedes **reportar** y **bloquear** a cualquier persona o negocio, y **eliminar tu cuenta** cuando quieras.

## Cómo reportar un problema de seguridad

Escribe por el perfil de GitHub «perezmigueljosedavid-eng» (ver [LICENSE](../LICENSE)). No publiques datos de otras personas.
