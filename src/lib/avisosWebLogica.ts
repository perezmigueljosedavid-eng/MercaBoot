/**
 * Lógica pura de los avisos del navegador (versión web): decide de qué se le avisa a la persona mirando lo que cambió en sus
 * datos. No usa el navegador, ni Supabase, ni pantallas: por eso se prueba con Node (carpeta `pruebas/`).
 *
 * Con la página abierta (aunque sea en otra pestaña o ventana), la app ya recibe en vivo los mensajes, los pedidos y los avisos
 * de las tiendas. Aquí se compara «cómo estaba» contra «cómo está» y se arma el aviso. (Con la página cerrada, los avisos
 * del servidor solo llegan a la app de Android.)
 *
 * Autor: José David Pérez Miguel
 */

export interface PreferenciasAvisos {
  mensajes: boolean;
  pedidos: boolean;
  avisos: boolean;
  /** Sin avisos de mensajes ni de tiendas de 10 de la noche a 7 de la mañana (los pedidos sí). */
  silencio: boolean;
}

export const PREFERENCIAS_POR_OMISION: PreferenciasAvisos = { mensajes: true, pedidos: true, avisos: true, silencio: true };

export interface ConversacionMin {
  id: string;
  negocioId: string;
  clienteId: string;
  clienteNombre: string;
  ultimoTexto?: string;
  ultimoAutor?: string;
  ultimoEn?: number;
}

export interface AvisoMin {
  id: string;
  negocioId: string;
  texto: string;
  fecha: number;
  hasta?: number;
}

export interface NegocioMin {
  id: string;
  nombre: string;
  /** Sin dueño = negocio del directorio que nadie administra todavía. */
  duenoId?: string;
}

/** Lo que importa de los datos de la cuenta para decidir los avisos. */
export interface FotoDeDatos {
  conversaciones: ConversacionMin[];
  avisos: AvisoMin[];
  negocios: NegocioMin[];
  favoritos: string[];
}

export type TipoAvisoWeb = 'mensaje' | 'pedido' | 'aviso';

export interface AvisoWeb {
  /** Identifica este aviso para no repetirlo. */
  clave: string;
  tipo: TipoAvisoWeb;
  titulo: string;
  cuerpo: string;
  /** Pantalla que se abre al tocarlo (solo pantallas de la app). */
  ruta: string;
}

const MARGEN_AL_ABRIR_MS = 5 * 60_000;

/** ¿Es de noche (10 pm a 7 am) a la hora de este momento? */
export function esDeNoche(cuando: Date): boolean {
  const h = cuando.getHours();
  return h >= 22 || h < 7;
}

/** Los avisos de un pedido (nuevo, aceptado, listo…) llegan al chat como mensajes que hablan del pedido. */
export function hablaDeUnPedido(texto: string): boolean {
  return /\bpedido\b|\bapartad[oa]\b|\bpagaste\b|\bpago\b/i.test(texto);
}

function recortar(texto: string, max = 140): string {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  return limpio.length > max ? `${limpio.slice(0, max - 1)}…` : limpio;
}

/**
 * Qué avisos hay que dar al pasar de `antes` a `ahora`.
 *  · `antes` en null = es la primera lectura: no se avisa de nada (todo lo que ya estaba, ya estaba).
 *  · `desde` = el momento en que se abrió la app (ms). Lo anterior a eso (con unos minutos de margen) nunca se avisa, así que
 *    aunque los datos lleguen tarde, no se avisa de cosas viejas.
 */
export function calcularAvisosWeb(antes: FotoDeDatos | null, ahora: FotoDeDatos, uid: string, desde: number, momento = Date.now()): AvisoWeb[] {
  if (!antes || !uid) return [];
  const salida: AvisoWeb[] = [];
  const negocioDe = (id: string) => ahora.negocios.find((n) => n.id === id);

  // Mensajes (y las tarjetas y avisos de pedidos, que también llegan como mensajes del chat)
  for (const c of ahora.conversaciones) {
    const ultimoEn = c.ultimoEn ?? 0;
    const previa = antes.conversaciones.find((x) => x.id === c.id);
    const cambio = previa ? ultimoEn > (previa.ultimoEn ?? 0) : ultimoEn > desde;
    if (!cambio || !c.ultimoAutor || c.ultimoAutor === uid || !c.ultimoTexto) continue;
    const negocio = negocioDe(c.negocioId);
    const soyCliente = c.clienteId === uid;
    const soyDueno = negocio?.duenoId === uid;
    if (soyCliente === soyDueno) continue; // ni una cosa ni la otra (o chat con mi propio negocio): nada que avisar
    salida.push({
      clave: `m:${c.id}:${ultimoEn}`,
      tipo: hablaDeUnPedido(c.ultimoTexto) ? 'pedido' : 'mensaje',
      titulo: soyCliente ? (negocio?.nombre ?? 'Tu tienda') : c.clienteNombre || 'Un cliente',
      cuerpo: recortar(c.ultimoTexto),
      ruta: soyCliente ? `/chat-negocio/${c.negocioId}` : `/chat-cliente/${c.id}`,
    });
  }

  // Avisos publicados por las tiendas que sigue
  for (const a of ahora.avisos) {
    if (antes.avisos.some((x) => x.id === a.id)) continue;
    if (a.fecha < desde - MARGEN_AL_ABRIR_MS) continue;
    if (a.hasta != null && a.hasta < momento) continue;
    if (!ahora.favoritos.includes(a.negocioId)) continue;
    const negocio = negocioDe(a.negocioId);
    if (!negocio || negocio.duenoId === uid) continue;
    salida.push({ clave: `a:${a.id}`, tipo: 'aviso', titulo: negocio.nombre, cuerpo: recortar(a.texto), ruta: `/negocio/${a.negocioId}` });
  }
  return salida;
}

/** De los avisos calculados, deja solo los que la persona quiere (según sus opciones) y a esta hora. */
export function filtrarPorPreferencias(avisos: AvisoWeb[], prefs: PreferenciasAvisos, cuando: Date): AvisoWeb[] {
  const noche = prefs.silencio && esDeNoche(cuando);
  return avisos.filter((a) => {
    if (a.tipo === 'mensaje' && !prefs.mensajes) return false;
    if (a.tipo === 'pedido' && !prefs.pedidos) return false;
    if (a.tipo === 'aviso' && !prefs.avisos) return false;
    if (noche && a.tipo !== 'pedido') return false;
    return true;
  });
}

/** Lee las opciones guardadas (cualquier cosa rara se ignora y queda lo de siempre: todo prendido). */
export function leerPreferencias(fila: unknown): PreferenciasAvisos {
  const f = (fila && typeof fila === 'object' ? fila : {}) as Record<string, unknown>;
  const b = (k: keyof PreferenciasAvisos) => (typeof f[k] === 'boolean' ? (f[k] as boolean) : PREFERENCIAS_POR_OMISION[k]);
  return { mensajes: b('mensajes'), pedidos: b('pedidos'), avisos: b('avisos'), silencio: b('silencio') };
}

/** Cómo se ve el aviso dentro de la app cuando la persona está mirando la pantalla (no hace falta uno del navegador). */
export function textoDeAvisoEnPantalla(a: AvisoWeb): string {
  const icono = a.tipo === 'aviso' ? '🏪' : a.tipo === 'pedido' ? '🛒' : '💬';
  return `${icono} ${a.titulo}: ${a.cuerpo}`;
}
