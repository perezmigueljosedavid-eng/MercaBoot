# La ficha de Mercaboot en Google Play

> Autor: José David Pérez Miguel

**Dónde se llena:** Play Console → tu app → **Crecer → Presencia en la tienda → Ficha principal de la tienda** (el nombre exacto del menú puede cambiar un poco).

Todo lo que se escribe está listo en archivos de texto para **copiar y pegar tal cual** (así no se rompen los acentos ni las comillas). Los límites de Google ya están revisados por una prueba automática.

## Textos (idioma por omisión: **Español (Latinoamérica)**)

| Campo en Play Console | Límite | Archivo para copiar |
|---|---|---|
| Nombre de la app | 30 caracteres | `ficha/titulo.txt` → **Mercaboot** |
| Descripción breve | 80 | `ficha/descripcion-corta.txt` |
| Descripción completa | 4000 | `ficha/descripcion-completa.txt` |
| Novedades de la versión | 500 | `ficha/novedades.txt` |

> **Importante:** dos líneas de la descripción hablan de cosas que dependen de que actives un servicio:
> - «Importa tu lista de precios desde una foto» y las recetas «escritas por una inteligencia artificial» necesitan la **llave de IA** (`ANTHROPIC_API_KEY` en Supabase). Si no la activas, **borra esas dos líneas** de la descripción, porque Google no quiere que la ficha prometa algo que la app no hace.
> - «Recibe pedidos y mensajes con avisos en tu teléfono» necesita la llave de Firebase (`FCM_SERVICE_ACCOUNT`). Si tu prueba de avisos no funciona, bórrala también.

## Imágenes

| Qué | Medida | Archivo |
|---|---|---|
| Ícono de la app | 512 × 512 px, PNG, ≤ 1 MB | `graficos/icono-512.png` |
| Gráfico de funciones (la portada) | 1024 × 500 px, PNG o JPG sin transparencia | `graficos/portada-1024x500.png` |
| **Capturas de pantalla del teléfono** | **mínimo 2, máximo 8** · PNG o JPG · entre 320 y 3840 px · el lado largo no más del doble del corto | **las tomas tú** (abajo) |

### Las capturas las tomas tú (5 minutos)

Tienen que ser de **tu app de verdad** en tu teléfono (Google lo revisa). Con la **cuenta de prueba**, no con tus datos personales.

**Cómo:** en el teléfono, botón de **encendido + bajar volumen** a la vez. Luego las pasas a tu computadora (por cable, WhatsApp «a ti mismo» o Google Fotos).

**Cuáles tomar (6 es lo ideal):**
1. **Inicio** del cliente, con negocios cercanos.
2. **Un negocio** abierto, con sus productos y precios.
3. **El carrito** con el botón «Apartar pedido».
4. **Un chat** con el negocio.
5. **«Pregúntale a Boti»** con una receta.
6. **El perfil del comerciante** con sus productos o avisos.

**Consejos:**
- Prepara antes: una **tienda de prueba** con 6–8 productos reales y un nombre claro. Que no salgan nombres, teléfonos ni mensajes de personas reales.
- Quita las notificaciones que se atraviesen y deja la hora en 12:00 si puedes.
- Si me mandas las capturas, **yo las acomodo** (con un marco de teléfono y una frase arriba) para que la ficha se vea más profesional. Eso es opcional.

## Datos de la tienda

| Campo | Qué poner |
|---|---|
| **Categoría** | Aplicación → **Compras** |
| **Etiquetas** | Las que Play te ofrezca más parecidas a «Compras», «Comercio local» o «Mercado» (hasta 5) |
| **Correo de contacto** | El **mismo** que pondrás en las páginas legales. Es público. |
| **Sitio web** *(opcional)* | `https://perezmigueljosedavid-eng.github.io/mercaboot-legal/` |
| **Teléfono** *(opcional)* | Déjalo vacío si no quieres que sea público |

## Reglas de Google que ya cumple esta ficha

- No promete cosas que la app no hace (revisa las dos líneas de arriba).
- Sin frases como «la mejor» o «número 1», sin precios, sin llamados a calificar con estrellas.
- Avisa que algunas recetas las escribe una IA, y dice que se pueden reportar.
- Dice quién la hizo y dónde (Oaxaca) sin datos personales.
- Las capturas que tomes **deben coincidir con la app publicada**: si más adelante cambias mucho el diseño, vuelve a tomarlas.

## ¿Y el nombre «Mercaboot 2»?

Hoy el nombre que aparece **debajo del ícono en el teléfono** es **«Mercaboot 2»** (así no se confunde con tu primera app, que sigue instalada en tu teléfono con otro paquete). En la tienda, el nombre público es el de arriba: **«Mercaboot»**.

- Si quieres que **los dos coincidan**, dime y cambio el nombre de la app a «Mercaboot» **antes del primer AAB que subas** (es una línea en `app.json`). Después de subirlo se puede cambiar, pero conviene decidirlo ya.
- El **identificador del paquete** (`com.mercaboot.v2`) **no se puede cambiar nunca** una vez subida la app a Google Play. Lo dejé así a propósito: ya tiene Firebase configurado y no se confunde con la app anterior. No se ve en la tienda (solo aparece en la dirección web de la ficha).
