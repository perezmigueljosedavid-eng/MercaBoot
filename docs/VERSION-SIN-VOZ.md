# Versión sin voz (rama `version-sin-voz`)

Sale de la versión 2 y cambia solo esto. Las ramas `version-final`, `version-voz` y `version-2` no se tocaron.

| Cambio | Qué se hizo |
|---|---|
| Sin voz | Se quitó la voz de Boti (la librería `expo-speech` y `src/lib/voz.ts`). Boti sigue en pantalla, sin hablar. Sus sonidos suaves (los de siempre) vienen prendidos de inicio; se apagan en Boti → ajustes. |
| Sonidos nuevos de Boti | 8 sonidos «cute» nuevos (campanita, burbuja, gotita, estrella, corazón, arcoíris, marimba y cajita de música). Se mezclan con los de siempre cada vez que lo tocan. Los genera `scripts/generar-sonidos-boti.py`. |
| Entrar con Google | Botón «Continuar con Google» al crear cuenta (cliente o comerciante) y al iniciar sesión. Falta que actives Google en Supabase: ver `docs/GOOGLE.md`. |
| Derechos de autor | Los cambios desde el 11 de diciembre de 2026 son a nombre de José David Pérez Miguel (ver `LICENSE`). |
| Cualquier lugar | Ya no dice «San Francisco Javier» en la app, la ayuda, el mapa, la IA ni la ficha de Google Play. |
| Productos sin iconos | Un producto sin foto ya no lleva dibujito (emoji). Si el comerciante sube una foto, esa sí se ve. También se quitaron los dibujitos del Catálogo. |
| Más formatos de lista | Se puede subir Excel (`.xlsx`), LibreOffice (`.ods`), CSV, TSV, texto o una foto. El `.xls` muy antiguo se pide guardarlo como `.xlsx`. |
| Más sencillo | «Subir mis productos» tiene dos botones grandes (archivo y foto) y lo demás en «Más opciones». En Inicio se quitó la tarjeta de fiestas. En Buscar se quitaron las notas largas. |
| Avisos al teléfono | El permiso se pide solo la primera vez que se entra (sin pantallas de por medio). Los avisos ya llevan el nombre de quien escribe y su mensaje. Se apagan de 10 pm a 7 am (se cambia en Perfil). |
| «Algo barato» | Ya no se toma como un producto: la búsqueda ordena por precio y al comerciante ya no le sale «buscaron algo barato y nadie lo tiene». |
| Google y avisos en la web | «Continuar con Google» también en la versión web (la página se va a Google y regresa con la sesión; hay que agregar la dirección de la web en Supabase: `docs/GOOGLE.md`, paso 4, punto 5). Avisos del navegador en **Perfil → Avisos** (mensajes, pedidos y avisos de tiendas, mientras la página esté abierta). |
| Seguridad y orden | Revisión completa de seguridad (ver `docs/SEGURIDAD.md`): entrar con Google usa el flujo seguro PKCE, las copias de seguridad automáticas de Android quedan apagadas, el enlace de «Olvidé mi contraseña» solo vale si es de recuperación y una función de la base de datos quedó con su `search_path` fijo. Documentos ordenados en `docs/`, portada nueva y guía para iPhone y computadora (`docs/IPHONE-Y-COMPUTADORA.md`). |

Pruebas: `pruebas/sin-voz.test.mjs` y `pruebas/google-sonidos.test.mjs` (más `pruebas/documentos.test.mjs` y `pruebas/web-google-avisos.test.mjs`; 122 pruebas en total con las anteriores).
El APK sale en Releases con el título «Mercaboot» (archivo `Mercaboot.apk`) y se instala encima de la versión anterior (misma app, `versionCode` 12). El nombre debajo del ícono y en «Acerca de» es solo «Mercaboot»: nunca lleva número de versión.
