# Formulario «Seguridad de los datos» de Google Play

> Autor: José David Pérez Miguel · Revisado contra el código y la base de datos de la versión 2 el 30 de noviembre de 2026.

**Qué es:** Google te hace llenar un formulario donde dices qué datos junta tu app. Se muestra a la gente en la página de la app como una «etiqueta de nutrición» de privacidad. Si dices algo que no es cierto, Google puede rechazar o quitar la app. Por eso estas respuestas salen de revisar lo que de verdad hace Mercaboot (no de una plantilla).

**Dónde se llena:** Play Console → tu app → **Contenido de la app** → **Seguridad de los datos**.

**Palabras que usa Google (en sencillo):**
- **Recopilar** = que el dato salga del teléfono hacia un servidor. Si solo se usa dentro del teléfono, *no* se recopila.
- **Compartir** = entregarlo a otra empresa para que lo use por su cuenta. Si una empresa solo lo procesa *por encargo tuyo* (como Supabase o Google FCM), Google **no** lo cuenta como compartir.
- **Efímero** = se usa en el momento y no se guarda.

---

## Paso 1 · Preguntas generales

| Pregunta | Respuesta |
|---|---|
| ¿Tu app recopila o comparte alguno de los tipos de datos requeridos? | **Sí** |
| ¿Todos los datos del usuario se cifran en tránsito? | **Sí** (todo va por HTTPS) |
| ¿Ofreces una forma de que los usuarios soliciten que se borren sus datos? | **Sí** |
| Enlace para pedir el borrado | `https://perezmigueljosedavid-eng.github.io/mercaboot-legal/eliminar-cuenta.html` *(solo cuando la página esté publicada)* |

## Paso 2 · Tipos de datos

Marca **solo** los de la columna «¿Recopila?» = Sí. Para cada uno, el formulario te pregunta si es *obligatorio u opcional* y *para qué se usa*.

### Información personal
| Tipo en Play Console | ¿Recopila? | ¿Comparte? | Obligatorio / opcional | Propósitos | De dónde sale en Mercaboot |
|---|---|---|---|---|---|
| Nombre | Sí | No | Obligatorio | Funcionalidad de la app · Administración de cuentas | Registro y perfil |
| Dirección de correo electrónico | Sí | No | Obligatorio | Funcionalidad de la app · Administración de cuentas | Registro; recuperar contraseña |
| ID de usuario | Sí | No | Obligatorio | Funcionalidad de la app · Administración de cuentas · Prevención de fraude y seguridad | El identificador interno de la cuenta |
| Dirección | Sí | No | Opcional | Funcionalidad de la app | Dirección del negocio; dirección de entrega en pedidos a domicilio |
| Número de teléfono | Sí | No | Opcional | Funcionalidad de la app | Perfil, pedidos y teléfono del negocio |
| Raza o etnia, orientación política, religión, orientación sexual, otra información | **No** | | | | |

### Información financiera
| Tipo | ¿Recopila? | ¿Comparte? | Obligatorio / opcional | Propósitos | De dónde sale |
|---|---|---|---|---|---|
| Información de pago del usuario | Sí | No | Opcional | Funcionalidad de la app | Un comerciante puede escribir sus datos de transferencia o su link de pago, para que sus clientes le paguen. Son privados. **Mercaboot no guarda tarjetas ni cobra.** |
| Historial de compras | Sí | No | Opcional | Funcionalidad de la app | Los pedidos que haces |
| Calificación crediticia, otra información financiera | **No** | | | | |

### Ubicación
| Tipo | ¿Recopila? | ¿Comparte? | Obligatorio / opcional | Propósitos | De dónde sale |
|---|---|---|---|---|---|
| Ubicación precisa | Sí | No | Opcional | Funcionalidad de la app | **Solo** si un comerciante toca «Usar mi ubicación actual» para guardar el punto de su negocio (es público, así lo encuentran). |
| Ubicación aproximada | **No** | | | | |

> **Importante:** la ubicación de un *cliente* nunca sale de su teléfono (solo calcula distancias ahí), por eso no cuenta como recopilada. Lo único que se guarda es el punto del negocio. El texto de la app («La ubicación de tu teléfono se usa en el teléfono… el punto de tu negocio sí es público») dice lo mismo.

### Mensajes
| Tipo | ¿Recopila? | ¿Comparte? | Obligatorio / opcional | Propósitos |
|---|---|---|---|---|
| Otros mensajes dentro de la app | Sí | No | Opcional | Funcionalidad de la app |
| Correos, SMS | **No** | | | |

### Fotos y videos
| Tipo | ¿Recopila? | ¿Comparte? | Obligatorio / opcional | Propósitos | Detalle |
|---|---|---|---|---|---|
| Fotos | Sí | No | Opcional | Funcionalidad de la app | Foto de perfil y logo del negocio (se guardan). La foto de la lista de precios se manda a la IA para leerla y **no se guarda**. |
| Videos | **No** | | | | La cámara no graba video. |

*Sobre «¿Procesado de forma efímera?»: responde **No** (porque la foto de perfil y el logo sí se guardan).*

### Actividad en la app
| Tipo | ¿Recopila? | ¿Comparte? | Obligatorio / opcional | Propósitos | De dónde sale |
|---|---|---|---|---|---|
| Historial de búsqueda en la app | Sí | No | Opcional | Funcionalidad de la app | Las «alertas de producto» que creas (la palabra que quieres que te avisen) |
| Otro contenido generado por el usuario | Sí | No | Opcional | Funcionalidad de la app | Reseñas, reportes, descripción de negocio y productos, avisos de los negocios |
| Otras acciones | Sí | No | Opcional | Funcionalidad de la app | Favoritos, bloqueos, clientes frecuentes |
| Páginas vistas, apps instaladas | **No** | | | | |

### Identificadores
| Tipo | ¿Recopila? | ¿Comparte? | Obligatorio / opcional | Propósitos | De dónde sale |
|---|---|---|---|---|---|
| ID de dispositivo u otros ID | Sí | No | Opcional | Funcionalidad de la app | El identificador que entrega Google (FCM) **solo si activas los avisos al teléfono**. Se borra al apagarlos o cerrar sesión. |

### Los demás tipos → **No**
Salud y buena forma física, Contactos, Calendario, Audio, Archivos y documentos, Información y rendimiento de la app (fallas, diagnósticos), Navegación web. Mercaboot no usa ninguna herramienta de análisis ni de fallas de terceros, y no pide acceso a contactos, micrófono ni archivos.

---

## Paso 3 · Prácticas de seguridad (preguntas finales)

| Pregunta | Respuesta |
|---|---|
| Datos cifrados en tránsito | **Sí** |
| Los usuarios pueden pedir que se borren sus datos | **Sí** (dentro de la app: Perfil → «Eliminar mi cuenta»; y por la página web de arriba) |
| Seguir la política de Familias de Google Play | **No** (la app es para mayores de 18) |
| Revisión de seguridad independiente | **No** |

---

## Dos detalles donde Google podría preguntar

1. **La IA (Anthropic).** El texto del platillo o la foto de la lista se mandan a Anthropic *por encargo de Mercaboot*, solo para armar la respuesta. Según las reglas de Google eso no es «compartir». Aun así, la política de privacidad lo dice con todas sus letras (sección 4). Si prefieres ser todavía más prudente, puedes marcar «Compartido: Sí» en *Fotos* y en *Otro contenido generado por el usuario* con el propósito «Funcionalidad de la app»; no te perjudica.
2. **El punto del mapa de un negocio es público.** Lo ven todas las personas que usan la app. Google no lo cuenta como «compartir con terceros», pero por eso la política lo explica en la sección 3.

## Si algún día cambias la app

Vuelve a revisar este formulario **antes** de publicar una versión nueva si agregas, por ejemplo: anuncios, estadísticas de uso (Firebase Analytics, Sentry…), inicio de sesión con Google, cobros dentro de la app o un nuevo permiso. Lo que dice el formulario y lo que hace la app tienen que coincidir siempre.
