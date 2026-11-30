# Mercaboot en Google Play: la guía maestra

> Autor: José David Pérez Miguel · Última revisión: 30 de noviembre de 2026

Esta es la guía que va **primero**. Te dice qué está listo, qué falta, **quién lo hace** y en qué orden. Cada paso manda a una guía más detallada (están en esta misma carpeta, `docs/play/`).

**Cómo leer las marcas**

| Marca | Significa |
|---|---|
| ✅ | Ya está hecho y probado |
| 🤖 | Lo hago yo (Claude) en cuanto me avises |
| 👤 | **Solo tú** lo puedes hacer: tiene dinero, identidad, contraseñas o publicar algo a tu nombre |

---

## 1 · En una mirada

| Parte | Estado |
|---|---|
| La app (código, base de datos y funciones del servidor) | ✅ Terminada. Pruebas automáticas en cada subida a GitHub |
| El archivo para Google Play (`.aab`) | ✅ La línea de armado funciona: la prueba del 30-nov-2026 salió completa (firmado, paquete `com.mercaboot.v2`, versión 9, Android 16 / API 36, permisos y 16 KB bien). Solo falta firmarlo con **tu** llave |
| La herramienta para crear tu llave | ✅ Ya está en tu computadora: **Documentos → Mercaboot-crear-llave** |
| Política de privacidad y «eliminar mi cuenta» (las pide Google) | ✅ Escritas, revisadas contra la app y con enlaces dentro de la app. Falta **publicarlas** (necesito tu correo y tu OK) |
| Textos de la ficha, ícono, portada y respuestas de los formularios | ✅ Listos para copiar y pegar |
| Reportar recetas de IA (lo pide Google para contenido de IA) | ✅ En la app y en la base de datos |
| Cuenta de desarrollador de Google Play | 👤 Falta |
| Tu llave de subida y los 2 secretos en GitHub | 👤 Falta (10 minutos) |
| Capturas de pantalla, cuentas de prueba, probadores | 👤 Falta |

---

## 2 · El camino, en orden

```
 A Cuenta de Play (👤) ─────┐
 B Tu llave (👤) ───────────┼──► G Armar el .aab (🤖) ──► Prueba interna ──► Prueba cerrada ──► Producción
 C Páginas legales (🤖+👤) ─┤                              (minutos)        (14 días)          (~7 días)
 D, E, F Formularios (👤) ──┘
```

Los pasos **A a F** se pueden hacer en cualquier orden (mientras espera la verificación de una cosa, avanzas con otra). El **G** necesita la **B**.

### A · Cuenta de desarrollador 👤 (≈ 30 min, más la espera de Google)
1. Entra a **play.google.com/console** con la cuenta de Google que quieras usar.
2. Elige cuenta **personal** (la de organización pide una empresa registrada).
3. Paga los **25 USD** (una sola vez), verifica tu **identificación oficial** y un **teléfono Android** con la app «Play Console».
4. Espera el correo de Google confirmando. Puede tardar de unas horas a varios días.

> El nombre que verifiques es el que Google muestra como desarrollador. Usa el de tu identificación.

### B · Tu llave de subida 👤 (≈ 10 min) → guía: `LLAVE-DE-SUBIDA.md`
1. Abre **Documentos → Mercaboot-crear-llave** y haz doble clic en **`crear-llave-de-subida.bat`**.
2. Sigue la pantalla: inventas una clave y pegas **dos secretos** en GitHub (`ANDROID_KEYSTORE_BASE64` y `ANDROID_KEYSTORE_PASSWORD`).
3. **Respalda** el archivo `.jks` y tu clave en **dos lugares** distintos (USB y tu Drive personal).
4. Avísame «ya están los secretos» y yo armo el archivo real.

### C · Páginas legales 🤖 + 👤 (≈ 10 min)
Google exige una **dirección web pública** con la política de privacidad y otra para pedir que borren tu cuenta.
1. 👤 Me dices el **correo público de contacto** (se verá en las páginas y en la ficha) y me das tu OK para publicarlas.
2. 🤖 Creo un repositorio público aparte, `mercaboot-legal`, con las tres páginas ya llenas y compruebo que abren.
3. 👤 Enciendes **GitHub Pages** (Settings → Pages → «Deploy from a branch» → `main` / `/ (root)`), o me autorizas a hacerlo contigo.
4. Las direcciones finales (ya están escritas en la app y en las guías):
   - `https://perezmigueljosedavid-eng.github.io/mercaboot-legal/privacidad.html`
   - `https://perezmigueljosedavid-eng.github.io/mercaboot-legal/eliminar-cuenta.html`

### D · Crear la app en Play Console 👤 (≈ 10 min)
**Crear app** → nombre **Mercaboot** → idioma **Español (Latinoamérica)** → **App** (no juego) → **Gratis** → acepta las declaraciones. *(Una app gratis no se puede volver de pago después.)*

### E · Contenido de la app 👤 (≈ 45 min, copiando y pegando)
- Los 12 formularios de «Contenido de la app»: **`DECLARACIONES.md`**.
- El formulario de datos que recoge la app: **`SEGURIDAD-DE-DATOS.md`**.
- Necesitas **dos cuentas de prueba** (una de cliente y una de comerciante) para que el revisor de Google pueda entrar. Las creas tú desde la app, porque llevan contraseña.

### F · Ficha de la tienda 👤 (≈ 20 min, más las capturas) → guía: `FICHA-DE-LA-TIENDA.md`
- Textos: carpeta `ficha/` (copiar y pegar tal cual). Imágenes: carpeta `graficos/` (ícono 512 y portada 1024×500).
- Tomas **6 capturas** de tu app en tu teléfono. Si me las mandas, las acomodo con un marco de teléfono (opcional).

### G · Armar el `.aab` y subirlo 🤖 + 👤 (≈ 30 min) → guía: `LLAVE-DE-SUBIDA.md`, partes 2 y 3
1. 🤖 Cuando estén tus 2 secretos, lanzo la construcción (≈ 18 minutos). Revisa sola que el archivo esté firmado con **tu** llave, que sea Android 16 (API 36), que no traiga permisos de más y que cumpla los 16 KB. Si algo falla, no te lo entrega.
2. 👤 Baja el resultado `Mercaboot-v2-AAB-para-Google-Play` (GitHub → Actions → la corrida → Artifacts). Es un `.zip` con `Mercaboot-v2.aab` adentro. *(Si prefieres, dime y te lo dejo en tu carpeta Documentos.)*
3. 👤 Play Console → **Pruebas → Prueba interna → Crear versión** → sube el `.aab` → **Guardar → Revisar → Iniciar lanzamiento**.

> ⚠️ **Nunca subas** el archivo `PRUEBA-NO-SUBIR-a-Google-Play-aab`. La primera vez que subes un `.aab`, Google recuerda *esa* llave como la tuya para siempre.

> ⚠️ **En tu teléfono:** si tienes instalada la APK de pruebas «Mercaboot 2» (la del enlace `v2-apk` de GitHub), **desinstálala antes** de instalar la de Play Store. Están firmadas con llaves distintas y Android no deja poner una encima de la otra. No pierdes tus datos: viven en la nube; solo tendrás que volver a iniciar sesión.

### H · Prueba cerrada y producción 👤 (14 días + ≈ 7) → guía: `PRUEBA-CERRADA.md`
Cuenta personal = Google pide **12 probadores inscritos 14 días seguidos** antes de dejarte publicar para todos. Consigue **15 a 20** (para que, aunque se salgan algunos, queden 12). Al día 14 pides el acceso a producción y Google responde casi siempre en 7 días o menos.

---

## 3 · ¿Qué le enseño a mi profesor?

| Nivel | Qué es | Cuándo lo tienes |
|---|---|---|
| **Prueba interna** | La app ya está **subida a Google Play** y se instala desde ahí (hasta 100 personas que tú agregas) | El mismo día que subes el `.aab` |
| **Prueba cerrada** | Lo mismo, cumpliendo la regla de los 12 probadores | Corre 14 días desde que todos acepten |
| **Producción** | Cualquiera la encuentra en Play Store | ≈ 7 días después de pedir el acceso |

Pregúntale cuál nivel le basta. Con lo más rápido (prueba interna) ya puedes enseñar la consola, el `.aab` subido y la app instalada desde Play Store.

---

## 4 · Decisiones ya tomadas (para no volver a dudar)

| Tema | Decisión |
|---|---|
| Paquete | `com.mercaboot.v2` — **no se puede cambiar nunca** después de subir |
| Versión | 5.0.0, `versionCode` 9 (cada archivo nuevo que subas necesita un número mayor) |
| Android | `targetSdk` 36 (lo que Google pide hoy) |
| Países | Solo **México** al principio |
| Edad | **18+** |
| Precio | Gratis, sin anuncios ni compras dentro de la app |
| Firma | **Play App Signing** (lo normal: Google guarda la llave de la app; tú guardas solo la de subida) |

**Decisiones que siguen siendo tuyas**

| Decisión | Mi recomendación |
|---|---|
| Nombre bajo el ícono: «Mercaboot 2» o «Mercaboot» | **«Mercaboot»**: así coincide con la tienda. Dime y lo cambio (una línea) **antes** del primer `.aab` |
| Correo público de contacto | Uno que revises seguido; ahí llegarán las solicitudes de borrar cuenta |
| Plan de Supabase (ver riesgos) | Gratis para las pruebas; Pro (25 USD/mes) antes de abrir al público |

---

## 5 · Lo que conviene saber antes de invitar probadores

| Riesgo | Qué pasaría | Qué hacer |
|---|---|---|
| **El plan gratis de Supabase se pausa** después de una semana sin actividad | Un revisor de Google (o un probador) abriría la app y nada cargaría; Google lo toma como app rota | Que los probadores la usen cada semana; entra tú a la app de vez en cuando. Si se pausa, se reactiva desde el panel de Supabase. Para producción, conviene el plan Pro |
| **Los correos de Supabase** (confirmar cuenta, «olvidé mi contraseña») salen con un servicio limitado | A personas fuera de tu equipo les puede no llegar el correo | Antes de invitar a los 12: configura un correo propio (SMTP) en Supabase → Authentication → Emails, y prueba registrando a una amiga |
| **La IA de recetas y «foto de lista de precios»** solo funcionan si pones la llave `ANTHROPIC_API_KEY` en Supabase | La ficha menciona funciones que no responden | Actívalas (guía de activación) o **borra esas dos líneas** de la descripción (`FICHA-DE-LA-TIENDA.md`) |
| **Los avisos al teléfono** solo funcionan si pones la llave `FCM_SERVICE_ACCOUNT` en Supabase | La ficha promete avisos que no llegan | Actívalos y haz la prueba (Perfil → Avisos al teléfono → «Mandarme un aviso de prueba»), o borra esa línea de la descripción |
| **Reportes de usuarios** | Google espera que revises lo que reportan (mensajes, recetas de IA) | Revisa la tabla `reportes` y `reportes_ia` cada semana: `docs/MODERACION.md` |
| **Perder la llave de subida** | No puedes actualizar la app hasta pedir una nueva a Google (tarda días) | El respaldo del paso B. Nunca se sube a GitHub (ya está en `.gitignore`) |

---

## 6 · Dónde está cada cosa

| Archivo (en `docs/play/`) | Para qué |
|---|---|
| `LEEME.md` | Esta guía |
| `LLAVE-DE-SUBIDA.md` | Crear la llave, los 2 secretos, armar el `.aab`, sacar versiones nuevas |
| `PRUEBA-CERRADA.md` | Los 12 probadores × 14 días, cómo conseguirlos, qué contestar para pedir producción |
| `DECLARACIONES.md` | Qué responder en cada formulario de «Contenido de la app» |
| `SEGURIDAD-DE-DATOS.md` | El formulario de datos, pregunta por pregunta |
| `FICHA-DE-LA-TIENDA.md` | Textos, imágenes y capturas de la ficha |
| `ficha/` | Los textos para copiar (título, descripción corta y completa, novedades) |
| `graficos/` | Ícono 512 y portada 1024×500 |
| `web/` | Las páginas de privacidad y de eliminar cuenta (las publica el paso C) |

Otras guías que te servirán: [`../GUIA-DE-ACTIVACION.md`](../GUIA-DE-ACTIVACION.md) (IA y avisos), [`../MODERACION.md`](../MODERACION.md) (reportes) y [`../HOJA-DE-RUTA-VERSION-2.md`](../HOJA-DE-RUTA-VERSION-2.md) (qué se hizo en la versión 2).
