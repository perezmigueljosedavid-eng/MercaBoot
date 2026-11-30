# Declaraciones de «Contenido de la app» en Google Play Console

> Autor: José David Pérez Miguel · Revisado contra el código de la versión 2 el 30 de noviembre de 2026.

Antes de publicar, Google te pide llenar una lista de formularios en **Play Console → tu app → Contenido de la app**. Aquí tienes qué responder en cada uno y **por qué**. (Si la pantalla de Google cambió de nombre en algo, busca el que más se parezca.)

## 1 · Política de privacidad
- **URL:** `https://perezmigueljosedavid-eng.github.io/mercaboot-legal/privacidad.html` *(solo cuando esté publicada)*.
- También debe estar **dentro de la app**: ya está en «Acerca de Mercaboot → Tu privacidad».

## 2 · Acceso a la app
La app **pide cuenta** para casi todo, así que debes dar acceso al revisor de Google.
- Elige: **«Toda o parte de mi app está restringida»** y agrega instrucciones.
- Crea **dos cuentas de prueba** tú mismo, desde la app (registro normal): una de **cliente** y una de **comerciante**. Yo no las creo por ti porque llevan contraseña.
- Plantilla para pegar:

```
Mercaboot necesita una cuenta. Usa cualquiera de estas dos (o crea la tuya con «Crear cuenta»):

CLIENTE
  Correo: ________________   Contraseña: ________________
COMERCIANTE (tiene un negocio de prueba con productos)
  Correo: ________________   Contraseña: ________________

Qué probar:
- Cliente: pestaña «Buscar» (o «Inicio») → abrir un negocio → «Agregar» productos → carrito → «Apartar pedido». En la ficha del negocio, «Chatear».
- Reportar: en el chat, mantén el dedo sobre un mensaje → «Reportar». En «Inicio», escribe un antojo (por ejemplo, «algo salado») y se abre «Pregúntale a Boti»: cada receta escrita por la IA trae «Reportar esta receta».
- Borrar cuenta: Perfil → hasta abajo «Eliminar mi cuenta».
La app necesita internet. No requiere códigos por SMS ni verificación en dos pasos.
```
- **Ojo con el correo de confirmación:** si al registrarte te pide confirmar el correo, usa un correo tuyo real. Con Gmail puedes usar `tunombre+cliente@gmail.com` y `tunombre+comerciante@gmail.com`: los dos llegan a tu bandeja.
- El negocio de prueba **se ve en la app para todos**. Ponle un nombre claro («Tienda de prueba – revisión de Google») y cuando Google apruebe, ciérralo o bórralo.

## 3 · Anuncios
**«No, mi app no contiene anuncios».** Es verdad: Mercaboot no tiene ninguna librería de anuncios.

## 4 · Clasificación del contenido (cuestionario IARC)
Te pide un correo y un cuestionario. Respuestas:
- **Categoría:** «Utilidad, productividad, comunicación u otro». *(Si te ofrece «Compras», también vale.)*
- **Violencia, sexo, lenguaje fuerte, drogas, apuestas, miedo:** **No** a todo.
- **¿Los usuarios pueden interactuar o intercambiar contenido?** **Sí** (chat, reseñas, descripciones de negocios).
- **¿Se comparte la ubicación del usuario con otros usuarios?** **No** (la ubicación del cliente nunca sale de su teléfono; solo se muestra el punto de un negocio).
- **¿Compras digitales dentro de la app?** **No.**
- **¿Hay moderación de ese contenido?** **Sí:** botón de **reportar** en mensajes, reseñas, negocios, productos, avisos y personas; **bloquear** personas; y reporte de recetas de IA.
- Resultado esperado: «Para todos» / PEGI 3 (con la nota «los usuarios interactúan»). Si te sale otra, no pasa nada.

## 5 · Público objetivo y contenido
- **Grupo de edad:** **18 años o más** *(solo esa casilla)*.
- **¿La app atrae a niños?** **No.** Con esto **no aplican** las reglas de «Familias».

## 6 · Seguridad de los datos
Ver **`SEGURIDAD-DE-DATOS.md`** (respuestas ya hechas, pregunta por pregunta).

## 7 · Eliminación de cuenta
- **¿La app permite crear cuenta?** Sí.
- **¿Permite eliminarla desde la app?** Sí: Perfil → «Eliminar mi cuenta».
- **URL para pedir el borrado:** `https://perezmigueljosedavid-eng.github.io/mercaboot-legal/eliminar-cuenta.html`. Esa página explica los dos caminos (con la app y por correo), qué se borra, qué se queda y en cuánto tiempo, como pide Google.

## 8 · Contenido generado por IA
Google exige que las apps con IA generativa **dejen reportar** lo que genera. Mercaboot ya lo tiene: cada receta de IA trae **«Reportar esta receta»** (la receta se quita de la pantalla al instante y llega a revisión). En la ficha de la tienda se avisa que algunas recetas las escribe una IA.
- Cómo revisar los reportes: `docs/MODERACION.md` (sección «Recetas escritas por la IA»).

## 8 bis · Contenido que escribe la gente (chat, reseñas, descripciones)
Google tiene una política para apps donde las personas escriben cosas (lo llama «contenido generado por los usuarios»). No es un formulario aparte, pero el revisor la mira, y la pregunta de moderación del cuestionario de clasificación (sección 4) depende de esto. Mercaboot ya cumple:
- **Aceptar reglas antes de publicar algo:** al crear la cuenta, la pantalla dice «Al crearla aceptas la política de privacidad y las reglas de la comunidad» (las dos son enlaces).
- **Reglas que definen lo prohibido:** «Acerca de Mercaboot → Reglas de la comunidad» (insultos, spam, engaños, contenido sexual, violento o ilegal, reseñas falsas) y lo que pasa a quien las rompa.
- **Reportar y bloquear dentro de la app:** mensajes, personas, negocios, reseñas y recetas de IA se pueden reportar; las personas se pueden bloquear.
- **Moderación continua:** alguien revisa los reportes. Ese alguien eres tú: `docs/MODERACION.md` explica cómo, y conviene hacerlo **cada semana** mientras la app esté publicada.

## 9 · Funciones financieras
**«Mi app no ofrece ninguna función financiera».** Mercaboot **no cobra, no mueve dinero y no guarda tarjetas**: solo muestra al cliente los datos de transferencia del negocio y cada pago se hace fuera de la app.

## 10 · Otras casillas
| Formulario | Respuesta |
|---|---|
| Apps de noticias | **No** |
| Seguimiento de contactos y estado de COVID-19 | **No** |
| Apps del gobierno | **No** |
| Funciones de salud | **No** (las recetas no son una app de salud) |
| ID de publicidad | **No usa** *(la revisión de permisos de cada AAB comprueba que no esté en el manifiesto)* |
| Permisos sensibles (SMS, llamadas, ubicación en segundo plano, todos los archivos) | **No usa ninguno** |

## 11 · Precio y distribución
- **Gratis.** *(Una app gratis no se puede convertir después en de pago: piénsalo bien.)*
- **Países:** empieza solo con **México**. Así no te piden trámites que aplican en otros países (por ejemplo, el estatus de «comerciante» en la Unión Europea). Más adelante agregas países.
- **Cumplimiento de leyes de exportación de EE. UU.:** marca que sí cumples. Mercaboot solo usa el cifrado normal de internet (HTTPS).

## 12 · Ficha principal de la tienda
Ver **`FICHA-DE-LA-TIENDA.md`**.
