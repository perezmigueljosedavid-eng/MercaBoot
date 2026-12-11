/**
 * Ayuda para las pruebas: la app escribe sus importaciones sin la extensión («./texto»), como lo pide Expo. Node, para
 * probar esos archivos directo, necesita «./texto.ts»; aquí se agrega solo si ese archivo existe.
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export async function resolve(especificador, contexto, siguiente) {
  if (/^\.\.?\//.test(especificador) && !/\.[a-z]+$/i.test(especificador) && contexto.parentURL) {
    const candidato = new URL(`${especificador}.ts`, contexto.parentURL);
    if (existsSync(fileURLToPath(candidato))) return siguiente(candidato.href, contexto);
  }
  return siguiente(especificador, contexto);
}
