// Prepara las páginas legales de Mercaboot (política de privacidad y «eliminar mi cuenta») para publicarlas en internet.
//   node scripts/preparar-paginas-legales.cjs --correo tucorreo@ejemplo.com [--fecha "30 de noviembre de 2026"] [--salida carpeta]
//
// Qué hace: toma las páginas de docs/play/web/, cambia {{CORREO}} por tu correo de contacto y {{FECHA}} por la fecha de hoy,
// y deja el resultado en la carpeta de salida (por omisión «sitio-legal/»), listo para subir a GitHub Pages.
// No cambia las páginas originales. Si falta el correo, no parece un correo, o queda algún {{…}} sin llenar, se detiene.
// Autor: José David Pérez Miguel
const fs = require('fs');
const path = require('path');

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** «30 de noviembre de 2026» */
function fechaEnEspanol(d = new Date()) {
  return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
}

/** Un correo normal: sin espacios, una sola arroba y un dominio con punto. (No es una validación perfecta, pero evita los errores de dedo.) */
function correoValido(c) {
  return typeof c === 'string' && c.length <= 120 && /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(c);
}

/** Cambia las marcas {{CORREO}} y {{FECHA}} de un texto. Falla si queda alguna marca sin llenar. */
function llenar(texto, { correo, fecha }) {
  if (!correoValido(correo)) throw new Error(`El correo «${correo ?? ''}» no parece un correo válido.`);
  const salida = texto.replaceAll('{{CORREO}}', correo).replaceAll('{{FECHA}}', fecha);
  const sobra = salida.match(/\{\{[^}]*\}\}/);
  if (sobra) throw new Error(`Quedó una marca sin llenar: ${sobra[0]}`);
  return salida;
}

function paginas(origen) {
  return fs.readdirSync(origen).filter((f) => f.endsWith('.html')).sort();
}

function main() {
  const args = process.argv.slice(2);
  const valor = (nombre) => {
    const i = args.indexOf(nombre);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const correo = valor('--correo');
  const fecha = valor('--fecha') || fechaEnEspanol();
  const origen = path.join(__dirname, '..', 'docs', 'play', 'web');
  const salida = path.resolve(valor('--salida') || 'sitio-legal');

  if (!correo) {
    console.error('Falta el correo de contacto.\nUso: node scripts/preparar-paginas-legales.cjs --correo tucorreo@ejemplo.com');
    process.exit(2);
  }
  try {
    fs.mkdirSync(salida, { recursive: true });
    for (const archivo of paginas(origen)) {
      const html = llenar(fs.readFileSync(path.join(origen, archivo), 'utf8'), { correo, fecha });
      fs.writeFileSync(path.join(salida, archivo), html);
      console.log(`  ✓ ${archivo}`);
    }
    fs.writeFileSync(path.join(salida, '.nojekyll'), '');
    console.log(`Listo: ${salida}`);
  } catch (e) {
    console.error(`Error: ${e.message}`);
    process.exit(1);
  }
}

module.exports = { fechaEnEspanol, correoValido, llenar, paginas };

if (require.main === module) main();
