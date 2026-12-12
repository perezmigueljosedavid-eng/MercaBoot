#!/usr/bin/env python3
"""
Genera los sonidos «cute» de Boti (assets/sonidos/*.wav): campanitas, burbujas, estrellitas, una cajita de música…
Todos son notas suaves (escala pentatónica, que nunca desentona), cortos y sin ruido, a 22 050 Hz, mono, 16 bits,
igual que los demás sonidos de Boti.

    python3 scripts/generar-sonidos-boti.py          → escribe los .wav nuevos en assets/sonidos
    python3 scripts/generar-sonidos-boti.py --revisar → solo revisa que existan y sean válidos

Autor: José David Pérez Miguel
"""
import math
import os
import sys
import wave

import numpy as np

SR = 22050
PICO = 0.75  # volumen máximo de cada sonido (los de Boti ya van bajitos: la app los toca al 30 %)
CARPETA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'sonidos')

# Notas (Hz). Pentatónica de Do: Do, Re, Mi, Sol, La.
C5, D5, E5, G5, A5 = 523.25, 587.33, 659.25, 783.99, 880.00
C6, D6, E6, G6, A6 = 1046.50, 1174.66, 1318.51, 1567.98, 1760.00
C7, E7 = 2093.00, 2637.02


def silencio(seg):
    return np.zeros(int(SR * seg))


def sumar(base, trozo, desde):
    """Pone «trozo» dentro de «base» a partir del segundo «desde» (amplía «base» si hace falta)."""
    i = int(SR * desde)
    fin = i + len(trozo)
    if fin > len(base):
        base = np.concatenate([base, np.zeros(fin - len(base))])
    base[i:fin] += trozo
    return base


def tono(freq, seg, parciales, caida, ataque=0.004, vibrato=0.0):
    """Una nota: suma de parciales (multiplo, volumen, rapidez con que se apaga) con un ataque suave."""
    t = np.arange(int(SR * seg)) / SR
    f = freq * (1 + vibrato * np.sin(2 * math.pi * 5.5 * t))
    fase = 2 * math.pi * np.cumsum(f) / SR
    y = np.zeros_like(t)
    for mult, vol, apaga in parciales:
        y += vol * np.sin(fase * mult) * np.exp(-(caida * apaga) * t)
    sube = np.minimum(1.0, t / ataque)
    return y * sube


# Cómo suena cada instrumento (múltiplo del tono, volumen, qué tan rápido se apaga)
CAMPANA = [(1.0, 1.0, 1.0), (2.01, 0.32, 1.6), (3.02, 0.14, 2.4), (5.4, 0.05, 3.5)]
CAJITA = [(1.0, 1.0, 1.0), (2.0, 0.28, 1.8), (3.0, 0.08, 2.6)]
MARIMBA = [(1.0, 1.0, 1.0), (4.0, 0.30, 3.2), (9.2, 0.04, 5.0)]
SUAVE = [(1.0, 1.0, 1.0), (2.0, 0.18, 1.4)]


def eco(y, ms=70, mezcla=0.22, veces=2):
    """Un eco muy suave, para que suene «aesthetic» y no seco."""
    paso = int(SR * ms / 1000)
    sal = np.concatenate([y, np.zeros(paso * veces + 1)])
    for k in range(1, veces + 1):
        sal[k * paso : k * paso + len(y)] += y * (mezcla**k)
    return sal


def terminar(y):
    """Quita el silencio sobrante, apaga el final sin chasquido y deja el volumen en PICO."""
    y = y - np.mean(y)
    fuerte = np.where(np.abs(y) > 0.02 * np.max(np.abs(y)))[0]
    y = y[: fuerte[-1] + int(SR * 0.05)]
    cola = min(len(y), int(SR * 0.03))
    y[-cola:] *= np.linspace(1, 0, cola)
    y[:8] *= np.linspace(0, 1, 8)
    return y / np.max(np.abs(y)) * PICO


def barrido(f0, f1, seg, caida, ataque=0.003):
    """Un tono que sube o baja de altura (burbujitas y gotas)."""
    t = np.arange(int(SR * seg)) / SR
    f = f0 * (f1 / f0) ** np.minimum(1.0, t / seg)
    fase = 2 * math.pi * np.cumsum(f) / SR
    return np.sin(fase) * np.exp(-caida * t) * np.minimum(1.0, t / ataque)


def campanita():
    y = silencio(0.1)
    y = sumar(y, tono(E6, 0.7, CAMPANA, 7), 0.0)
    y = sumar(y, tono(A6, 0.8, CAMPANA, 6.5), 0.11)
    return eco(y, 85, 0.25)


def burbuja():
    y = silencio(0.3)
    y = sumar(y, barrido(420, 1250, 0.075, 16) * 1.0, 0.0)
    y = sumar(y, barrido(560, 1500, 0.06, 22) * 0.5, 0.115)
    return y


def gotita():
    y = silencio(0.3)
    y = sumar(y, barrido(1900, 780, 0.07, 30), 0.0)
    y = sumar(y, tono(780, 0.25, SUAVE, 17) * 0.45, 0.03)
    return eco(y, 60, 0.18, 1)


def estrella():
    y = silencio(0.2)
    for i, f in enumerate([C6, E6, G6, C7, E7]):
        y = sumar(y, tono(f, 0.35, CAJITA, 9) * (1.0 - 0.07 * i), 0.075 * i)
    return eco(y, 95, 0.24)


def corazon():
    y = silencio(0.2)
    y = sumar(y, tono(G5, 0.4, SUAVE, 8, 0.012, 0.004), 0.0)
    y = sumar(y, tono(C6, 0.55, SUAVE, 6.5, 0.012, 0.004), 0.15)
    return eco(y, 90, 0.2)


def arcoiris():
    y = silencio(0.2)
    for i, f in enumerate([C5, D5, E5, G5, A5, C6, D6, E6]):
        y = sumar(y, tono(f, 0.5, CAMPANA, 8) * (0.7 + 0.04 * i), 0.055 * i)
    return eco(y, 110, 0.3, 3)


def marimba():
    y = silencio(0.1)
    y = sumar(y, tono(E5, 0.25, MARIMBA, 14), 0.0)
    y = sumar(y, tono(A5, 0.3, MARIMBA, 13), 0.1)
    y = sumar(y, tono(C6, 0.35, MARIMBA, 12), 0.2)
    return eco(y, 70, 0.15, 1)


def cajita():
    notas = [G6, E6, G6, C7, A6, G6, E6]
    ritmo = [0.0, 0.1, 0.2, 0.3, 0.46, 0.56, 0.66]
    y = silencio(0.2)
    for f, d in zip(notas, ritmo):
        y = sumar(y, tono(f, 0.4, CAJITA, 10), d)
    return eco(y, 100, 0.25)


SONIDOS = {
    'campanita': campanita,
    'burbuja': burbuja,
    'gotita': gotita,
    'estrella': estrella,
    'corazon': corazon,
    'arcoiris': arcoiris,
    'marimba': marimba,
    'cajita': cajita,
}


def escribir(nombre, y):
    datos = (np.clip(y, -1, 1) * 32767).astype('<i2')
    with wave.open(os.path.join(CARPETA, nombre + '.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(datos.tobytes())


def revisar():
    mal = []
    for nombre in SONIDOS:
        ruta = os.path.join(CARPETA, nombre + '.wav')
        if not os.path.exists(ruta):
            mal.append(f'falta {nombre}.wav')
            continue
        with wave.open(ruta) as w:
            n = w.getnframes()
            d = np.frombuffer(w.readframes(n), dtype='<i2')
            if (w.getnchannels(), w.getsampwidth(), w.getframerate()) != (1, 2, SR):
                mal.append(f'{nombre}.wav no es mono / 16 bits / {SR} Hz')
            if not 0.12 <= n / SR <= 1.3:
                mal.append(f'{nombre}.wav dura {n / SR:.2f} s')
            if np.max(np.abs(d)) > 0.8 * 32767:
                mal.append(f'{nombre}.wav suena demasiado fuerte')
            if abs(int(d[0])) > 600 or abs(int(d[-1])) > 600:
                mal.append(f'{nombre}.wav empieza o termina con chasquido')
    return mal


if __name__ == '__main__':
    if '--revisar' in sys.argv:
        problemas = revisar()
        if problemas:
            print('Problemas:\n  · ' + '\n  · '.join(problemas))
            sys.exit(1)
        print(f'Los {len(SONIDOS)} sonidos nuevos están bien.')
    else:
        os.makedirs(CARPETA, exist_ok=True)
        for nombre, hacer in SONIDOS.items():
            y = terminar(hacer())
            escribir(nombre, y)
            print(f'{nombre}.wav  {len(y) / SR:.2f} s')
        problemas = revisar()
        if problemas:
            print('Problemas:\n  · ' + '\n  · '.join(problemas))
            sys.exit(1)
