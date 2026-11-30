// Plugin de Expo: la firma «de subida» para Google Play.
//
// Por qué existe: «npx expo prebuild» arma el proyecto de Android firmando la versión de tienda («release») con la llave de PRUEBA
// de Android (debug). Google Play no acepta eso: pide un AAB firmado con una llave propia, la «llave de subida». Esa llave es
// secreta y jamás se guarda en el repositorio: vive como secreto de GitHub (ANDROID_KEYSTORE_BASE64 y ANDROID_KEYSTORE_PASSWORD) y
// el flujo .github/workflows/build-aab.yml la pone en un archivo temporal mientras compila.
//
// Cómo funciona: SOLO si al generar el proyecto existe la variable MERCABOOT_LLAVE_ARCHIVO, este plugin le agrega a
// android/app/build.gradle una firma «release» que lee la llave de variables de entorno (archivo, clave y alias) y hace que la versión
// de tienda use esa firma. Sin esa variable no hace NADA: el APK de siempre (build-apk.yml) y los proyectos de quien programa en su
// computadora salen exactamente igual que antes.
//
// Si la plantilla de Expo cambia y no se encuentra dónde poner la firma, este plugin se detiene con un error claro; así nunca se
// entrega por accidente un AAB firmado con la llave de prueba.
//
// Autor: José David Pérez Miguel
const { withAppBuildGradle } = require('expo/config-plugins');

/** Variables de entorno que lee Gradle (las pone el flujo de GitHub Actions; ninguna se imprime). */
const VARIABLES = {
  archivo: 'MERCABOOT_LLAVE_ARCHIVO',
  clave: 'MERCABOOT_LLAVE_CLAVE',
  alias: 'MERCABOOT_LLAVE_ALIAS',
};

/** Alias de la llave dentro del archivo (lo fija scripts/crear-llave-de-subida.ps1). */
const ALIAS_POR_OMISION = 'mercaboot-upload';

const BLOQUE_RELEASE = `        release {
            // Llave de SUBIDA a Google Play. La pone el servidor de compilación con secretos; nunca está en el repositorio.
            storeFile file(System.getenv("${VARIABLES.archivo}"))
            storePassword System.getenv("${VARIABLES.clave}")
            keyAlias System.getenv("${VARIABLES.alias}") ?: "${ALIAS_POR_OMISION}"
            keyPassword System.getenv("${VARIABLES.clave}")
        }
`;

/**
 * Le agrega la firma «release» a android/app/build.gradle y hace que la versión de tienda la use.
 * Devuelve el texto nuevo; lanza un error si no encuentra dónde hacerlo. Si ya estaba puesta, no cambia nada.
 */
function aplicarFirmaDeSubida(gradle) {
  if (gradle.includes(`System.getenv("${VARIABLES.archivo}")`)) return gradle;

  // 1) La firma «release», justo antes de la «debug» dentro de signingConfigs { … }
  const conFirma = gradle.replace(/(signingConfigs\s*\{[ \t]*\n)([ \t]*)(debug\s*\{)/, (_todo, abre, sangria, debug) => `${abre}${BLOQUE_RELEASE}${sangria}${debug}`);
  if (conFirma === gradle) {
    throw new Error(
      'con-firma-de-subida: no encontré «signingConfigs { debug { … } }» en android/app/build.gradle. ' +
        'La plantilla de Expo cambió: hay que actualizar plugins/con-firma-de-subida.js (y no subir un AAB firmado con la llave de prueba).',
    );
  }

  // 2) La versión de tienda (buildTypes → release) usa esa firma en vez de la de prueba
  const completo = conFirma.replace(/(buildTypes\s*\{[\s\S]*?\brelease\s*\{[^}]*?)signingConfig signingConfigs\.debug/, '$1signingConfig signingConfigs.release');
  if (completo === conFirma) {
    throw new Error(
      'con-firma-de-subida: no encontré «signingConfig signingConfigs.debug» dentro de buildTypes → release en android/app/build.gradle. ' +
        'La plantilla de Expo cambió: hay que actualizar plugins/con-firma-de-subida.js.',
    );
  }
  return completo;
}

function conFirmaDeSubida(config) {
  // Sin la variable no se toca nada (APK de siempre y compilaciones locales)
  if (!process.env[VARIABLES.archivo]) return config;
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('con-firma-de-subida: android/app/build.gradle no está en Groovy; hay que actualizar plugins/con-firma-de-subida.js.');
    }
    cfg.modResults.contents = aplicarFirmaDeSubida(cfg.modResults.contents);
    return cfg;
  });
}

module.exports = conFirmaDeSubida;
module.exports.aplicarFirmaDeSubida = aplicarFirmaDeSubida;
module.exports.VARIABLES = VARIABLES;
module.exports.ALIAS_POR_OMISION = ALIAS_POR_OMISION;
