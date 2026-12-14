import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { leerEstadistica } from './juegoBoti';
import { CLAVE_REGALITOS, leerPuesto, ponerRegalo, PUESTO_INICIAL, puestoValido, type Puesto, type Regalo } from './regalitos';

/**
 * Lo que está puesto de los «Regalitos de Boti» y el récord que los abre, compartido por toda la app (Boti lo lee para
 * ponerse el accesorio, el juego para elegir el cielo y las notas, y la pantalla de regalitos para cambiarlos).
 * Todo vive en el teléfono; si algo falla al leer o guardar, la app sigue con lo de inicio.
 * Autor: José David Pérez Miguel
 */

const CLAVE_JUEGO = 'mercaboot:juego:v1';

export interface EstadoRegalitos {
  puesto: Puesto;
  /** El mejor puntaje de «Boti al vuelo»: de ahí sale lo que está abierto. */
  record: number;
  /** Ya se leyó lo guardado. */
  listo: boolean;
}

let estado: EstadoRegalitos = { puesto: PUESTO_INICIAL, record: 0, listo: false };
const oyentes = new Set<() => void>();
let cargando: Promise<void> | null = null;

function poner(nuevo: EstadoRegalitos) {
  estado = nuevo;
  oyentes.forEach((o) => o());
}

/** Lee lo guardado (una sola vez por sesión). */
export function cargarRegalitos(): Promise<void> {
  if (!cargando) {
    cargando = Promise.all([AsyncStorage.getItem(CLAVE_JUEGO), AsyncStorage.getItem(CLAVE_REGALITOS)])
      .then(([juego, puesto]) => {
        const record = leerEstadistica(juego).record;
        poner({ puesto: leerPuesto(puesto, record), record, listo: true });
      })
      .catch(() => poner({ ...estado, listo: true }));
  }
  return cargando;
}

/** Lo que se ve ahora (sin tener que esperar a React). */
export const regalitosAhora = (): EstadoRegalitos => estado;

function guardar(puesto: Puesto) {
  AsyncStorage.setItem(CLAVE_REGALITOS, JSON.stringify(puesto)).catch(() => {});
}

/** Pone un regalo que ya está abierto. Devuelve `false` si todavía no se puede. */
export function elegirRegalo(regalo: Regalo): boolean {
  const nuevo = ponerRegalo(estado.puesto, regalo, estado.record);
  if (nuevo === estado.puesto) return estado.puesto[regalo.tipo] === regalo.id;
  guardar(nuevo);
  poner({ ...estado, puesto: nuevo });
  return true;
}

/** El juego avisa aquí cada vez que termina una partida, para que se abran los regalos del rango nuevo al instante. */
export function avisarRecord(record: number) {
  const r = Math.max(estado.record, Math.floor(record) || 0);
  if (r === estado.record) return;
  poner({ ...estado, record: r, puesto: puestoValido(estado.puesto, r) });
}

const suscribir = (oyente: () => void) => {
  oyentes.add(oyente);
  void cargarRegalitos();
  return () => {
    oyentes.delete(oyente);
  };
};

/** Para las pantallas: se vuelven a dibujar solas cuando cambia algo. */
export function useRegalitos(): EstadoRegalitos {
  return useSyncExternalStore(suscribir, regalitosAhora, regalitosAhora);
}

/** Solo para las pruebas y para empezar de cero. */
export function reiniciarRegalitos() {
  cargando = null;
  poner({ puesto: PUESTO_INICIAL, record: 0, listo: false });
}
