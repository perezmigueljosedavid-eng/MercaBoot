// Revisa que las bibliotecas nativas (.so) de un APK o de un AAB estén listas para los teléfonos con páginas de memoria de 16 KB.
//   node scripts/revisar-16kb.cjs Mercaboot-v2.apk [otro.aab …]
//
// Por qué existe: desde el 1 de noviembre de 2025 Google Play no acepta apps nuevas ni actualizaciones (que apunten a Android 15 o más
// nuevo) cuyas bibliotecas nativas de 64 bits no estén alineadas a 16 KB. Una biblioteca mal alineada hace que la app se cierre sola
// en los teléfonos nuevos, y Play Console lo rechaza al subir el AAB. Esta revisión corre en GitHub antes de entregar el archivo.
//
// Qué mira: en cada .so de 64 bits (arm64-v8a y x86_64) cada segmento de carga («PT_LOAD») debe tener p_align ≥ 16384.
// Las de 32 bits (armeabi-v7a, x86) solo se informan: no cuentan para este requisito.
// Solo lee los archivos; no cambia nada. Necesita el comando «unzip» (viene en los servidores de GitHub y en Linux/macOS).
// Autor: José David Pérez Miguel
const fs = require('fs');
const { execFileSync } = require('child_process');

const PAGINA_16KB = 16384;
const PT_LOAD = 1;
const ABIS_64 = new Set(['arm64-v8a', 'x86_64']);

/** Lee los segmentos de carga de un archivo ELF. Devuelve { ok:false, motivo } si no se puede leer. */
function leerElf(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 52 || buf.readUInt32BE(0) !== 0x7f454c46) return { ok: false, motivo: 'no es un archivo ELF' };
  const clase = buf[4]; // 1 = 32 bits, 2 = 64 bits
  const orden = buf[5]; // 1 = little endian
  if ((clase !== 1 && clase !== 2) || orden !== 1) return { ok: false, motivo: 'formato ELF que no se reconoce' };
  const es64 = clase === 2;
  if (es64 && buf.length < 64) return { ok: false, motivo: 'encabezado ELF incompleto' };

  const phoff = es64 ? Number(buf.readBigUInt64LE(0x20)) : buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(es64 ? 0x36 : 0x2a);
  const phnum = buf.readUInt16LE(es64 ? 0x38 : 0x2c);
  if (phnum === 0 || phentsize < (es64 ? 56 : 32) || phoff + phnum * phentsize > buf.length) {
    return { ok: false, motivo: 'tabla de segmentos ELF incompleta' };
  }

  const cargas = [];
  for (let i = 0; i < phnum; i++) {
    const o = phoff + i * phentsize;
    if (buf.readUInt32LE(o) !== PT_LOAD) continue;
    if (es64) {
      cargas.push({ offset: buf.readBigUInt64LE(o + 8), vaddr: buf.readBigUInt64LE(o + 16), align: buf.readBigUInt64LE(o + 48) });
    } else {
      cargas.push({ offset: BigInt(buf.readUInt32LE(o + 4)), vaddr: BigInt(buf.readUInt32LE(o + 8)), align: BigInt(buf.readUInt32LE(o + 28)) });
    }
  }
  return { ok: true, bits: es64 ? 64 : 32, cargas };
}

/** ¿Este .so está listo para páginas de 16 KB? → { ok, motivo?, alineacion? } */
function revisarElf(buf) {
  const elf = leerElf(buf);
  if (!elf.ok) return { ok: false, motivo: elf.motivo };
  if (elf.cargas.length === 0) return { ok: false, motivo: 'no tiene segmentos de carga' };
  const minima = elf.cargas.reduce((m, c) => (c.align < m ? c.align : m), elf.cargas[0].align);
  const alineacion = Number(minima);
  if (minima < BigInt(PAGINA_16KB)) return { ok: false, motivo: `alineación de ${alineacion} bytes (debe ser ${PAGINA_16KB} o más)`, alineacion, bits: elf.bits };
  return { ok: true, alineacion, bits: elf.bits };
}

/** Los .so de un APK o AAB: [{ nombre, abi }] (en el AAB están en base/lib/<abi>/ y en el APK en lib/<abi>/). */
function listarBibliotecas(archivo) {
  const nombres = execFileSync('unzip', ['-Z1', archivo], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\n');
  const lista = [];
  for (const nombre of nombres) {
    const m = /(?:^|\/)lib\/([^/]+)\/[^/]+\.so$/.exec(nombre.trim());
    if (m) lista.push({ nombre: nombre.trim(), abi: m[1] });
  }
  return lista;
}

function leerDelZip(archivo, nombre) {
  return execFileSync('unzip', ['-p', archivo, nombre], { maxBuffer: 512 * 1024 * 1024 });
}

/** Revisa un APK o AAB completo → { errores: [], avisos: [], resumen: [] } */
function revisarArchivo(archivo) {
  const errores = [];
  const avisos = [];
  const resumen = [];
  const libs = listarBibliotecas(archivo);
  const porAbi = new Map();
  for (const l of libs) porAbi.set(l.abi, (porAbi.get(l.abi) ?? 0) + 1);

  if (libs.length === 0) {
    errores.push('no encontré ninguna biblioteca nativa (.so): el archivo no se armó bien');
    return { errores, avisos, resumen };
  }
  if (![...porAbi.keys()].some((a) => ABIS_64.has(a))) {
    errores.push('no trae bibliotecas de 64 bits (arm64-v8a): Google Play exige 64 bits');
  }

  for (const l of libs) {
    const r = revisarElf(leerDelZip(archivo, l.nombre));
    const corto = l.nombre.replace(/^base\//, '');
    if (!ABIS_64.has(l.abi)) {
      if (!r.ok) avisos.push(`${corto}: ${r.motivo} (32 bits: no cuenta para Google Play)`);
      continue;
    }
    if (!r.ok) errores.push(`${corto}: ${r.motivo}`);
  }
  for (const [abi, n] of [...porAbi].sort()) resumen.push(`${abi}: ${n} biblioteca${n === 1 ? '' : 's'}${ABIS_64.has(abi) ? ' (64 bits, se revisan)' : ' (32 bits, solo informativo)'}`);
  return { errores, avisos, resumen };
}

function main() {
  const archivos = process.argv.slice(2);
  if (archivos.length === 0) {
    console.error('Uso: node scripts/revisar-16kb.cjs Mercaboot-v2.apk [archivo.aab …]');
    process.exit(2);
  }
  let fallo = false;
  for (const archivo of archivos) {
    if (!fs.existsSync(archivo)) {
      console.error(`Error: no encuentro ${archivo}.`);
      process.exit(2);
    }
    const { errores, avisos, resumen } = revisarArchivo(archivo);
    console.log(`== ${archivo} ==`);
    for (const r of resumen) console.log(`  ${r}`);
    for (const a of avisos) console.log(`  • ${a}`);
    if (errores.length) {
      fallo = true;
      for (const e of errores.slice(0, 40)) console.error(`  ✗ ${e}`);
      if (errores.length > 40) console.error(`  … y ${errores.length - 40} más`);
    } else {
      console.log('  ✓ Todas las bibliotecas de 64 bits están alineadas a 16 KB o más.');
    }
  }
  if (fallo) {
    console.error(
      '✗ Hay bibliotecas sin alinear a 16 KB: Google Play rechazaría el AAB y la app fallaría en teléfonos nuevos. ' +
        'Suele resolverse actualizando la librería que la trae (npx expo install --fix) o usando una versión nueva de Expo.',
    );
    process.exit(1);
  }
}

module.exports = { leerElf, revisarElf, listarBibliotecas, revisarArchivo, PAGINA_16KB };

if (require.main === module) main();
