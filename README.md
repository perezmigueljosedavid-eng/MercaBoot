# 🛒 Mercaboot

**Mercaboot** te dice **qué hay hoy en los negocios cerca de ti**, antes de salir de casa: productos, precios, horarios, pedidos apartados y chat con el negocio. Sirve en cualquier colonia, pueblo o ciudad.

Es un proyecto de **José David Pérez Miguel** e **Izebel Altamirano Carreño** para la materia de **Inteligencia Artificial** de la Licenciatura en Computación (UABJO, Oaxaca).

## 📲 Descargar y probar

| Dónde | Cómo | |
|---|---|---|
| 🤖 **Android** | Descarga **`Mercaboot.apk`** desde [Releases](https://github.com/perezmigueljosedavid-eng/MercaBoot/releases/latest) y ábrelo | ✅ Listo |
| 🖥️ **Computadora** | Versión web en el navegador (o `npm run web`) | ✅ Funciona · [cómo](docs/IPHONE-Y-COMPUTADORA.md) |
| 🍎 **iPhone** | Versión web en Safari → *Añadir a pantalla de inicio* | ✅ Funciona · [cómo](docs/IPHONE-Y-COMPUTADORA.md) |
| 🍎 App Store | Requiere cuenta Apple Developer | ⏳ [Qué falta](docs/IPHONE-Y-COMPUTADORA.md) |

Instrucciones paso a paso: [`LEEME.md`](LEEME.md) · Para activar IA, avisos y Google: [`docs/GUIA-DE-ACTIVACION.md`](docs/GUIA-DE-ACTIVACION.md).

## ✨ Qué trae esta versión («sin voz», rama `version-sin-voz`)

* **Boti** (la mascota) con **44 sonidos suaves y «cute»** y **25 emociones** distintas según la pantalla, la hora y lo que haces, sin repetir lo mismo; te **ayuda y recomienda** (se apaga cuando quieras). Sin voz.
* **Minijuego «Boti al vuelo»**: se ofrece cuando no hay internet (y siempre en Perfil → Boti), con rachas, rangos y récord guardado en el teléfono.
* **Entrar con Google** (Android y web) o con correo y contraseña, como cliente o como comerciante.
* **Para cualquier lugar**: ya no está atada a una sola comunidad.
* **Tiendas con muchos productos**: subir la lista en **Excel, LibreOffice, CSV, texto o una foto**, precios de hoy, escáner de códigos de barras y horario que abre y cierra el negocio solo.
* **Pedidos y pagos**: efectivo, transferencia o link de tarjeta del propio negocio (Mercaboot no cobra ni guarda tarjetas).
* **Avisos al teléfono** tipo WhatsApp y **recetas con IA** (se activan con cuentas del autor; vienen listas y dormidas). En la versión web hay **avisos del navegador** mientras la página esté abierta.
* **Compartir el negocio** con enlace, QR y cartel para imprimir; **reportar y bloquear**; **eliminar mi cuenta**.

Qué cambió exactamente: [`docs/VERSION-SIN-VOZ.md`](docs/VERSION-SIN-VOZ.md).

## 🔒 Seguridad

Las tablas tienen seguridad por filas, las funciones de IA y avisos exigen sesión y tienen límites, las contraseñas nunca se guardan en el teléfono y entrar con Google usa el flujo seguro PKCE. La revisión completa, con lo que **falta que haga el autor**, está en [`docs/SEGURIDAD.md`](docs/SEGURIDAD.md).

## 🗂️ Cómo está ordenado este repositorio

| Carpeta o archivo | Qué hay |
|---|---|
| `src/` | El código de la app (pantallas en `src/app`, componentes en `src/ui`, lógica en `src/lib` y `src/ia`) |
| `supabase/` | La base de datos (`esquema.sql` y las actualizaciones, todo junto en `actualizacion-v2-todo.sql`) y las funciones del servidor |
| `assets/` | Íconos, imágenes y los sonidos de Boti |
| `docs/` | **Toda la documentación**, con índice en [`docs/README.md`](docs/README.md) |
| `pruebas/` | Pruebas automáticas (`npm test`) |
| `scripts/` | Herramientas para armar la app (íconos, web, revisiones, sonidos) |
| `.github/workflows/` | Lo que GitHub hace solo: revisar el código, armar el APK, el AAB para Google Play y la versión web |
| `disparador-*.txt`, `publicar-web.txt` | Archivos que, al cambiarlos, hacen que GitHub arme el APK, el AAB o la web |

📚 **Documentación completa:** [`docs/README.md`](docs/README.md)

## 🌿 Ramas y versiones

Cada versión tiene su propia rama y su propio APK. **Las ramas de versiones anteriores no se modifican.**

| Versión | Rama | Descarga |
|---|---|---|
| **Mercaboot (la actual)** | `version-sin-voz` | [la versión más reciente](https://github.com/perezmigueljosedavid-eng/MercaBoot/releases/latest) (cada APK lleva su número: `v21`, `v22`…) |
| Versión 2 | `version-2` | [`v2-apk`](https://github.com/perezmigueljosedavid-eng/MercaBoot/releases/tag/v2-apk) |
| Mercaboot Voz (Boti habla) | `version-voz` | [`voz-apk`](https://github.com/perezmigueljosedavid-eng/MercaBoot/releases/tag/voz-apk) |
| Versión final 4.x (la registrada) | `version-final` | [`final-apk`](https://github.com/perezmigueljosedavid-eng/MercaBoot/releases/tag/final-apk) |
| Avances de la materia | `avance1-app`, `avance2-app` | [`avance1-apk`](https://github.com/perezmigueljosedavid-eng/MercaBoot/releases/tag/avance1-apk), [`avance2-apk`](https://github.com/perezmigueljosedavid-eng/MercaBoot/releases/tag/avance2-apk), [`avance2-1-apk`](https://github.com/perezmigueljosedavid-eng/MercaBoot/releases/tag/avance2-1-apk) |

Ramas automáticas (no se editan a mano): `gh-pages` (la versión web publicada) y `build-log*` (cómo salió cada compilación).

## 💡 Idea del proyecto

En muchas ocasiones, los clientes necesitan acudir a una tienda, pollería, cremería, tortillería, carnicería o negocio de comida para comprar algún producto, pero desconocen si este se encuentra disponible. Esto puede provocar desplazamientos innecesarios cuando, por ejemplo, un producto ya se agotó o el establecimiento se encuentra cerrado.

MercaBoot busca solucionar este problema mediante una plataforma donde los comerciantes puedan mantener actualizada la información de sus productos y los clientes puedan consultarla antes de acudir al establecimiento.

## 👥 Tipos de usuarios

La aplicación contará principalmente con dos tipos de usuarios:

### 👤 Cliente

El cliente podrá:

* Registrarse e iniciar sesión.
* Consultar diferentes negocios locales.
* Ver los productos disponibles.
* Consultar si un producto se encuentra agotado.
* Ver promociones y avisos.
* Consultar horarios y servicio a domicilio.
* Calificar los negocios mediante estrellas.
* Escribir reseñas y comentarios.
* Identificarse como cliente frecuente y, posteriormente, obtener posibles beneficios.
* Utilizar un asistente de Inteligencia Artificial para obtener recomendaciones de comida y recetas.

### 🏪 Comerciante

El comerciante podrá:

* Registrarse como vendedor/comerciante.
* Registrar su negocio.
* Agregar y administrar productos.
* Actualizar la disponibilidad de sus productos.
* Publicar avisos.
* Informar cuando un producto se haya agotado.
* Publicar promociones.
* Indicar si el negocio está abierto o cerrado.
* Indicar si cuenta con servicio a domicilio.

## 🤖 Inteligencia Artificial

Uno de los componentes principales de MercaBoot será la integración de **Inteligencia Artificial**.

El usuario podrá realizar consultas mediante lenguaje natural. Por ejemplo:

> "Se me antoja algo salado para hacer de comer."

La IA podrá generar diferentes ideas de comida o recetas y posteriormente relacionarlas con los productos disponibles dentro de los negocios registrados en MercaBoot.

Por ejemplo, si una receta necesita pollo, tortillas y quesillo, la aplicación podrá mostrar los negocios que actualmente cuentan con esos productos disponibles.

También se contempla que la IA pueda recomendar establecimientos que ya tengan comida preparada relacionada con lo que el usuario está buscando.

## ©️ Autoría y derechos de autor

**Mercaboot** (aplicación, código, diseño de la interfaz, base de datos, personaje «Boti», logotipo, título, sonidos, textos y documentación) es obra de **José David Pérez Miguel** (autor principal) e **Izebel Altamirano Carreño** (segunda autora).

Todos los cambios y elementos nuevos desde el 11 de diciembre de 2026 (versión «sin voz», inicio de sesión con Google, sonidos nuevos de Boti y lo que se agregue después) son obra de **José David Pérez Miguel** y los derechos de autor sobre ellos son únicamente a su nombre.

Copyright © 2026 José David Pérez Miguel. **Todos los derechos reservados.** Ver el archivo [`LICENSE`](LICENSE). Las piezas de terceros conservan sus licencias: ver [`THIRD-PARTY-LICENSES.md`](THIRD-PARTY-LICENSES.md).
