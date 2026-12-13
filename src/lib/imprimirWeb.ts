/**
 * Imprimir una página HTML suelta desde el navegador (la versión web de Mercaboot).
 *
 * `window.print()` imprime SIEMPRE la página que se está viendo, con todos sus botones y textos (y `expo-print` en la web hace
 * justo eso: no usa el HTML que le pasas). Por eso, para imprimir el cartel, aquí se arma el HTML en una página aparte (un marco
 * invisible, o una ventana nueva en el teléfono) y se imprime ESA página: sale solo el cartel.
 * Devuelve `null` si todo salió bien, o el texto (en español sencillo) que hay que mostrar si algo falló.
 * Autor: José David Pérez Miguel
 */

/** ¿Es un teléfono o tableta? Ahí el marco invisible no siempre imprime lo correcto, y una ventana aparte sí. */
function esTactil(): boolean {
  if (typeof navigator === 'undefined') return false;
  const agente = navigator.userAgent ?? '';
  // iPadOS dice ser una Mac, pero tiene pantalla táctil
  return /iPhone|iPad|iPod|Android/i.test(agente) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1);
}

/** Imprime el HTML dentro de un marco invisible de esta misma página y lo quita cuando termina. */
function conMarco(html: string): boolean {
  const marco = document.createElement('iframe');
  marco.setAttribute('aria-hidden', 'true');
  marco.setAttribute('tabindex', '-1');
  marco.title = 'Cartel para imprimir';
  Object.assign(marco.style, { position: 'fixed', right: '0', bottom: '0', width: '1px', height: '1px', border: '0', opacity: '0', pointerEvents: 'none' });
  let quitado = false;
  const quitar = () => {
    if (quitado) return;
    quitado = true;
    marco.remove();
  };
  marco.onload = () => {
    const ventana = marco.contentWindow;
    if (!ventana) {
      quitar();
      return;
    }
    ventana.addEventListener('afterprint', () => setTimeout(quitar, 500));
    ventana.focus();
    // un respiro para que dibuje el cartel antes de abrir la ventana de impresión
    setTimeout(() => {
      try {
        ventana.print();
      } catch {
        quitar();
      }
    }, 250);
    // por si el navegador nunca avisa que terminó
    setTimeout(quitar, 10 * 60 * 1000);
  };
  marco.srcdoc = html;
  document.body.appendChild(marco);
  return true;
}

/** Abre una ventana nueva con el cartel y manda a imprimir desde ahí. */
function enVentana(html: string): string | null {
  const ventana = window.open('', '_blank');
  if (!ventana) return 'Tu navegador bloqueó la ventana del cartel. Permite las ventanas emergentes de esta página y vuelve a intentar.';
  ventana.document.open();
  ventana.document.write(html);
  ventana.document.close();
  ventana.focus();
  setTimeout(() => {
    try {
      ventana.print();
    } catch {
      /* la persona todavía puede imprimir desde el menú del navegador */
    }
  }, 400);
  return null;
}

export function imprimirHtmlEnWeb(html: string): string | null {
  if (typeof document === 'undefined' || typeof window === 'undefined') return 'Imprimir solo funciona desde el navegador o desde la app.';
  try {
    if (!esTactil() && conMarco(html)) return null;
  } catch {
    /* si el marco falla, se intenta con una ventana */
  }
  try {
    return enVentana(html);
  } catch {
    return 'No pudimos abrir la impresión. Prueba desde otro navegador.';
  }
}
