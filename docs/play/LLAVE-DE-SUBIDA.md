# La llave de subida (y cómo sacar el archivo para Google Play)

> Autor: José David Pérez Miguel

## ¿Qué es esto y por qué hace falta?

Google Play **no acepta el APK** que has estado instalando en tu teléfono. Pide un archivo distinto, el **AAB** (`.aab`), y que esté **firmado con una llave tuya**.

Piensa en la llave como el **sello personal de tu app**: con él Google sabe que las actualizaciones vienen de ti y no de otra persona. Se crea **una sola vez** y se guarda para siempre.

> **Ejemplo:** es como la llave de tu casa. Si la pierdes, puedes pedir una copia (con trámite), pero si se la das a otra persona, entra quien no debe.

Como tu app va en **Play App Signing** (lo normal y lo que recomienda Google), en realidad hay dos llaves:
- **Llave de subida** (la que haces aquí): firma el archivo que *tú le mandas* a Google.
- **Llave de la app** (la guarda Google): firma lo que le llega a la gente. Tú no tienes que tocarla.

Si algún día pierdes la llave de subida, Google te puede dar otra (tarda unos días). Por eso es mucho menos grave que perder la de la app.

---

## Parte 1 · Crear la llave (tú, en tu computadora con Windows, unos 5 minutos)

**Qué necesitas:** tu computadora con Windows y estar conectado a internet. Si no tienes Java, el programa te ofrece instalarlo.

1. **Ya los dejé en tu computadora:** abre **Documentos → Mercaboot-crear-llave**. Ahí están, **juntos**, estos dos archivos (tienen que quedarse en la misma carpeta):
   - `crear-llave-de-subida.bat`
   - `crear-llave-de-subida.ps1`

   *(Si algún día no están: en GitHub, repositorio **MercaBoot**, rama **version-2**, carpeta **scripts**; botón verde «Code» → «Download ZIP», y buscas los dos dentro de `scripts`.)*
2. *(Opcional)* Si quieres ver qué hacen antes de correrlos, ábrelos con el Bloc de notas: son solo texto y están comentados en español.
3. Haz **doble clic** en `crear-llave-de-subida.bat`.
   - Si Windows dice «Windows protegió su PC», toca **Más información → Ejecutar de todas formas**. Es normal con archivos descargados; el contenido lo puedes leer tú mismo (es texto, ábrelo con el Bloc de notas).
4. Sigue lo que dice la pantalla:
   1. **Inventa una clave** (mínimo 12 caracteres, con letras y números). La escribes dos veces. Mientras escribes **no se ve nada**: es normal.
   2. El programa crea el archivo de la llave en `Documentos\Mercaboot-llave\mercaboot-llave-de-subida.jks`.
   3. Copia a tu portapapeles el texto de la llave y **abre en tu navegador** la página de GitHub para crear un secreto.
   4. En esa página, en **Name** escribe exactamente `ANDROID_KEYSTORE_BASE64`, en **Secret** pega con **Ctrl + V** (es un texto larguísimo, es normal) y toca **Add secret**.
   5. De vuelta en el programa, presiona **Enter**. Ahora crea otro secreto con el nombre `ANDROID_KEYSTORE_PASSWORD`, y en **Secret** escribe **la clave que inventaste**. **Add secret**.
5. Al final se abre la carpeta donde quedó el archivo. **Haz un respaldo** (ver abajo).

> **Qué NO hacer:** no le des tu clave a nadie (ni a mí, Claude, ni a tu compañera por chat), no subas el archivo `.jks` a GitHub y no lo mandes por mensaje. El archivo y la clave son lo único que no se puede reemplazar fácilmente.

### El respaldo (importante, 2 minutos)

Copia estas dos cosas a **dos lugares distintos**:
- El archivo `mercaboot-llave-de-subida.jks`
- Tu clave (en un administrador de contraseñas, o escrita en papel guardado)

Lugares sugeridos: una memoria USB **y** tu Google Drive personal.

### Si algo sale mal

| Qué ves | Qué significa | Qué hacer |
|---|---|---|
| «No encontré keytool» | Falta Java | Escribe **S** para que lo instale con winget, o instala «Temurin 21» desde adoptium.net. Luego abre el `.bat` otra vez. |
| «Esa clave no abre la llave» | Escribiste mal la clave | Vuelve a intentarlo. El programa **nunca reemplaza** una llave que ya exista. |
| «Debe tener al menos 12 caracteres» | Clave muy corta | Usa una más larga, con letras y números (sin acentos ni ñ). |

---

## Bonus · La misma llave también quita el aviso de «app dañina» del APK

Mientras no esté en Google Play, el APK que instalas en tu teléfono sale firmado con la **llave de pruebas de Android** (la misma que usa cualquier app en desarrollo). Android y Play Protect desconfían de ella y por eso salen avisos como «app no verificada» o «puede ser dañina».

En cuanto existen los dos secretos de la Parte 1 (`ANDROID_KEYSTORE_BASE64` y `ANDROID_KEYSTORE_PASSWORD`), el flujo **Construir APK** se firma **solo** con tu llave propia, sin que hagas nada más. Antes de publicar comprueba que la firma sea la tuya y no la de pruebas; si no lo es, no publica.

**Una sola cosa a tener en cuenta:** la primera vez que instales un APK firmado con tu llave, si ya tenías la app instalada con la firma anterior, Android dirá que hay un **conflicto** con la app existente. Desinstala «Mercaboot» (tus cuentas y datos están en la nube, no se pierden) e instala la nueva. Después, todas las versiones se instalan encima sin problema.

**Lo que esto NO quita:** el aviso que pone el navegador al descargar cualquier `.apk` («este tipo de archivo puede dañar tu dispositivo») y el de Play Protect de las apps que no vienen de Google Play siguen existiendo, pero con la firma propia dejan de verse como una app anónima y desconocida. Para que desaparezcan del todo, la app tiene que estar en Google Play (Partes 2 y 3).

---

## Parte 2 · Armar el AAB firmado (lo hago yo, o tú con un clic)

Cuando ya estén los dos secretos en GitHub:

- **Si me avisas, yo lo armo**: edito `disparador-aab.txt` y GitHub lo compila (unos 18 minutos).
- **O lo haces tú:** GitHub → pestaña **Actions** → «Construir AAB para Google Play» → botón **Run workflow** → elige la rama `version-2` → **Run workflow**.

Cuando termina (palomita verde ✓), abre esa corrida y baja hasta **Artifacts**:
- `Mercaboot-v2-AAB-para-Google-Play` ← **este es el bueno**. Se descarga como `.zip`; adentro está `Mercaboot-v2.aab`.
- `PRUEBA-NO-SUBIR-a-Google-Play-aab` ← **este NO se sube nunca**. Sale cuando faltan los secretos y solo sirve para probar que todo funciona.

> **Por qué no subir el de prueba:** la primera vez que subes un AAB, Google recuerda *esa* llave como tu llave de subida para siempre. Si subes el de prueba, tu llave verdadera no serviría.

La corrida revisa por ti, antes de entregar el archivo, que:
- esté firmado con **tu** llave (y no con la de pruebas de Android),
- el paquete sea `com.mercaboot.v2` y la versión la correcta,
- apunte a **Android 16 (API 36)**, que es lo que Google Play pide hoy,
- los permisos sean los esperados (sin permisos peligrosos de más),
- las bibliotecas de 64 bits estén alineadas a **16 KB** (los teléfonos nuevos lo exigen).

Si cualquiera de esas revisiones falla, **no te entrega el archivo** y te dice por qué.

---

## Parte 3 · Subirlo a Google Play

Mira `docs/play/LEEME.md` (paso a paso desde cero) y `docs/play/PRUEBA-CERRADA.md`.

## Cada vez que quieras publicar una versión nueva

1. Subes el número `versionCode` en `app.json` (si el último fue 9, el siguiente es 10). **Google no acepta dos archivos con el mismo número.**
2. Vuelves a armar el AAB (Parte 2) y lo subes a Play Console.

Con la **misma llave** de siempre. Por eso el respaldo.
