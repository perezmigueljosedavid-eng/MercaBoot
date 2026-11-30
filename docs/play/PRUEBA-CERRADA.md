# Prueba cerrada: los 12 probadores y los 14 días

> Autor: José David Pérez Miguel · Reglas de Google verificadas en su ayuda oficial el 30 de noviembre de 2026.

## La regla en una frase

Si tu cuenta de desarrollador de Google Play es **personal** (creada después del 13 de noviembre de 2023, o sea, casi seguro la tuya), Google **no te deja publicar para todo el mundo** hasta que hagas una **prueba cerrada con al menos 12 personas que se queden inscritas 14 días seguidos**.

- «Seguidos» quiere decir que si una persona se sale y vuelve a entrar, **su cuenta de 14 días empieza de cero**.
- No es un trámite de papel: Google revisa que de verdad la hayan usado.
- Después de los 14 días, **solicitas el «acceso a producción»** y Google responde casi siempre en 7 días o menos.

## ¿Entonces qué le muestro a mi profesor?

Tienes **tres niveles**, de más rápido a más lento:

| Nivel | Qué es | Cuánto tarda | Qué demuestra |
|---|---|---|---|
| **1. Prueba interna** | Subes el AAB y hasta 100 personas (que tú agregas por correo) la instalan desde Play Store | Minutos (normalmente sin revisión de Google) | **Que la app ya está subida a Google Play** y se instala desde ahí |
| **2. Prueba cerrada** | Lo mismo, pero con la regla de los 12 probadores × 14 días | 14 días + revisión | Que cumples el requisito para publicar |
| **3. Producción** | Cualquier persona en tu país la encuentra en Play Store | ~7 días después de pedir el acceso | App publicada |

**Mi recomendación:** sube a **prueba interna hoy** (es lo que enseñas si tu profesor pide «subida a Play Store») y abre la **prueba cerrada el mismo día** para que corran los 14 días. Pregúntale a tu profesor cuál nivel le basta: casi seguro es el 1 o el 2.

## Plan con fechas (hoy es 30 de noviembre de 2026)

| Día | Qué pasa |
|---|---|
| Hoy – mañana | Creas tu cuenta de desarrollador (25 USD, una sola vez) y verificas tu identidad |
| Cuando termine la verificación | Subes el AAB firmado a **prueba interna** y a **prueba cerrada**; mandas el enlace a tus probadores |
| Día 1 | Los 12+ probadores aceptan la invitación e instalan |
| Días 1–14 | Usan la app; tú recoges sus comentarios |
| Día 14 | Pides el «acceso a producción» |
| ~7 días después | Google responde; publicas |

Si todos aceptan el 3 de diciembre, la fecha más temprana para pedir producción es el **17 de diciembre**.

## Cómo conseguir los 12 (y que se queden)

Pide **15 a 20** personas para que, aunque algunas se salgan, queden más de 12.

Requisitos de cada probador: un **teléfono Android** y una **cuenta de Google (Gmail)**.

Dónde buscarlos:
- Tu grupo de la carrera (UABJO) y tu compañera Izebel.
- Familiares y vecinos de tu colonia, sobre todo **dueños de negocios** (son tus usuarios reales).
- Los clientes y comerciantes que ya probaron la app en tu exposición.

Cómo pedírselo (puedes copiar el mensaje):

> Hola, ya subí mi app **Mercaboot** a Google Play y necesito 12 probadores durante 14 días. Solo necesitas un Android y tu Gmail. ¿Me pasas el correo con el que entras a Play Store? Te mando un enlace: lo abres, tocas «Hacerme tester», instalas y la usas cuando quieras (busca qué hay en las tiendas, chatea con un negocio, aparta un pedido). **Por favor no salgas de la prueba en 14 días** y avísame si algo falla. ¡Gracias!

**Que se queden y que la usen:**
- Mándales un recordatorio a los 3, 7 y 12 días.
- Pídeles cosas concretas: «busca un negocio, abre el chat, aparta un pedido, pon una alerta».
- Guarda sus comentarios (capturas de WhatsApp o una libreta): los vas a resumir en el formulario de producción.

## Pasos en Play Console

1. **Pruebas → Pruebas cerradas → Crear pista** (ponle «Amigos y comunidad»).
2. **Testers:** crea una lista de correos (Gmail) y pega los de tus probadores.
3. **Países:** deja **México**.
4. **Crear versión nueva** → sube el AAB firmado → pon notas de versión → **Guardar** → **Revisar versión** → **Iniciar lanzamiento**.
5. En la pestaña **Testers** copia el **enlace para unirse** y mándaselo a todos.
6. Cuenta 14 días desde que **todos** hayan aceptado.

## Al día 14: solicitar el acceso a producción

Play Console te muestra el botón **«Solicitar acceso a producción»**. Te hace tres bloques de preguntas. Aquí tienes una **base para responder** (cámbiala con lo que de verdad pase en tu prueba; **no inventes números**):

**1. Sobre tu prueba cerrada**
- *¿Qué tan fácil fue conseguir testers?* → «Conseguí [N] testers entre compañeros de la carrera, familiares y comerciantes de mi colonia. Fue fácil porque la app resuelve algo que les interesa: saber qué hay en las tiendas cercanas sin salir de casa.»
- *¿Qué tan involucrados estuvieron?* → «Usaron [las funciones que de verdad usaron: buscar negocios, chat, pedidos, alertas, reseñas]. Su uso se parece al esperado en producción porque…»
- *Resumen de comentarios y cómo los recopilaste:* → «Los recogí por WhatsApp. Los principales fueron…»

**2. Sobre tu app**
- *Público objetivo:* personas mayores de 18 años que compran en negocios de barrio, y los dueños de esos negocios (tiendas, pollerías, tortillerías, fruterías).
- *Propuesta de valor:* ver qué hay hoy en las tiendas de tu comunidad (productos, precios, horarios), apartar pedidos y hablar con el negocio antes de salir de casa.
- *Instalaciones esperadas el primer año:* un rango **honesto** (por ejemplo, «100–1,000», o el que corresponda a tu colonia y zonas vecinas).

**3. Preparación para producción**
- *Cambios que hiciste por la prueba:* los arreglos reales que hiciste con base en los comentarios.
- *Cómo supiste que estaba lista:* «Los probadores la usaron [N] días sin fallas graves; revisé que cumple las políticas de Google Play (datos, contenido de IA, borrado de cuenta).»

Si Google te la rechaza, normalmente es por **pocos probadores activos** o **poca actividad**: te dice qué falta y puedes seguir probando y volver a pedirla.

## Qué hacer con tu cuenta de desarrollador (solo tú)

- Crearla en `play.google.com/console` (25 USD, una sola vez).
- Verificar tu **identidad** (identificación oficial) y un **teléfono Android** (con la app de Play Console).
- Cuenta **personal**, no de organización (la de organización pide empresa registrada).

**Yo no puedo hacer esto por ti**: son pagos y datos de identidad que solo tú puedes meter.
