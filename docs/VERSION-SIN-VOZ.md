# Versión sin voz (rama `version-sin-voz`)

Sale de la versión 2 y cambia solo esto. Las ramas `version-final`, `version-voz` y `version-2` no se tocaron.

| Cambio | Qué se hizo |
|---|---|
| Sin voz | Se quitó la voz de Boti (la librería `expo-speech` y `src/lib/voz.ts`). Boti sigue en pantalla, sin hablar. Sus sonidos suaves quedan apagados de inicio (se prenden en Boti → ajustes). |
| Cualquier lugar | Ya no dice «San Francisco Javier» en la app, la ayuda, el mapa, la IA ni la ficha de Google Play. |
| Productos sin iconos | Un producto sin foto ya no lleva dibujito (emoji). Si el comerciante sube una foto, esa sí se ve. También se quitaron los dibujitos del Catálogo. |
| Más formatos de lista | Se puede subir Excel (`.xlsx`), LibreOffice (`.ods`), CSV, TSV, texto o una foto. El `.xls` muy antiguo se pide guardarlo como `.xlsx`. |
| Más sencillo | «Subir mis productos» tiene dos botones grandes (archivo y foto) y lo demás en «Más opciones». En Inicio se quitó la tarjeta de fiestas. En Buscar se quitaron las notas largas. |
| Avisos al teléfono | El permiso se pide solo la primera vez que se entra (sin pantallas de por medio). Los avisos ya llevan el nombre de quien escribe y su mensaje. Se apagan de 10 pm a 7 am (se cambia en Perfil). |
| «Algo barato» | Ya no se toma como un producto: la búsqueda ordena por precio y al comerciante ya no le sale «buscaron algo barato y nadie lo tiene». |

Pruebas: `pruebas/sin-voz.test.mjs` (86 pruebas en total con las anteriores).
El APK sale en Releases → «Mercaboot sin voz» y se instala encima de «Mercaboot 2» (misma app, `versionCode` 10).
