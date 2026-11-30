/** El «createClient» de mentira: devuelve el cliente que cada prueba deja en globalThis.__clienteFalso. */
export function createClient() {
  return globalThis.__clienteFalso;
}
