/**
 * Los datos de la pantalla «Créditos» (src/app/creditos.tsx): quiénes salen, con qué marco y con qué pegatinas encima.
 * Es solo información (sin pantalla ni librerías) para que se pueda revisar con pruebas.
 * Las fotos están en assets/creditos/. La foto de José David va tal cual, sin retoques; la de Izebel se mejoró y lleva fondo de estudio.
 * Autor: José David Pérez Miguel
 */

/** Cómo se mueve cada pegatina cuando está quieta (y la app respeta «reducir movimiento» del teléfono). */
export type MovimientoPegatina = 'brilla' | 'cuelga' | 'rebota' | 'gira';

export type ClavePegatina = 'liston' | 'estrellaPlata' | 'botonEstrella' | 'botonAzul';

export interface DatosPegatina {
  /** Archivo dentro de assets/creditos/. */
  archivo: string;
  /** Medidas reales de la imagen en píxeles (una prueba revisa que sigan siendo ciertas). */
  ancho: number;
  alto: number;
  movimiento: MovimientoPegatina;
}

export const PEGATINAS: Record<ClavePegatina, DatosPegatina> = {
  liston: { archivo: 'liston-cuadros.png', ancho: 352, alto: 224, movimiento: 'cuelga' },
  estrellaPlata: { archivo: 'estrella-plata.png', ancho: 352, alto: 336, movimiento: 'brilla' },
  botonEstrella: { archivo: 'boton-estrella.png', ancho: 352, alto: 342, movimiento: 'rebota' },
  botonAzul: { archivo: 'boton-azul.png', ancho: 352, alto: 347, movimiento: 'rebota' },
};

/** Una pegatina puesta sobre un marco. Las medidas son para un marco de 250 de ancho y se escalan con él; los negativos sobresalen. */
export interface PegatinaPuesta {
  clave: ClavePegatina;
  ancho: number;
  /** Grados (positivo = hacia la derecha). */
  giro: number;
  izq?: number;
  der?: number;
  arr?: number;
  aba?: number;
}

export interface Persona {
  id: 'david' | 'izebel';
  nombre: string;
  /** Igual que en «Acerca de» y en el aviso de derechos de autor. */
  rol: string;
  /** Foto ya recortada en forma de mancha, dentro de assets/creditos/. */
  foto: string;
  fotoAncho: number;
  fotoAlto: number;
  descripcionFoto: string;
  /** Lo que va pegado sobre la foto (poquito: una grande y una chiquita). */
  pegatinas: PegatinaPuesta[];
}

/** El ancho del marco en la pantalla (como máximo; en teléfonos angostos se achica). */
export const ANCHO_MARCO = 250;

export const PERSONAS: Persona[] = [
  {
    id: 'david',
    nombre: 'José David Pérez Miguel',
    rol: 'Autor principal',
    foto: 'marco-david.webp',
    fotoAncho: 560,
    fotoAlto: 685,
    descripcionFoto: 'Foto de José David Pérez Miguel',
    pegatinas: [
      { clave: 'liston', ancho: 92, giro: -16, izq: -22, arr: -14 },
      { clave: 'botonEstrella', ancho: 58, giro: -12, der: -10, aba: 2 },
    ],
  },
  {
    id: 'izebel',
    nombre: 'Izebel Altamirano Carreño',
    rol: 'Segunda autora',
    foto: 'marco-ella.webp',
    fotoAncho: 560,
    fotoAlto: 702,
    descripcionFoto: 'Foto de Izebel Altamirano Carreño',
    pegatinas: [
      { clave: 'estrellaPlata', ancho: 78, giro: 12, der: -18, arr: -14 },
      { clave: 'botonAzul', ancho: 52, giro: 8, izq: -6, aba: 6 },
    ],
  },
];

/** Una sola línea; los créditos completos de lo que usa la app (licencias) están en «Acerca de» y en THIRD-PARTY-LICENSES.md. */
export const HECHA_CON = 'Hecha con Open Food Facts, Plus Jakarta Sans, Expo y Supabase.';

/** De dónde son los autores (una línea corta bajo el título de la pantalla). */
export const ESCUELA = {
  carrera: 'Licenciatura en Computación',
  facultad: 'Facultad de Ciencias',
  universidad: 'Universidad Autónoma Benito Juárez de Oaxaca',
};

export const DERECHOS = '© 2026 José David Pérez Miguel. Todos los derechos reservados.';
