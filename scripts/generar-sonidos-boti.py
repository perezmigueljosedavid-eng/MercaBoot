#!/usr/bin/env python3
"""
Genera los sonidos «cute» de Boti (assets/sonidos/*.wav): campanitas, burbujas, estrellitas, una cajita de música…
y los que acompañan el entorno (la mañana, el carrito, un pedido, volver a tener señal…) y el juego «Boti al vuelo».
Todos son notas suaves (escala pentatónica, que nunca desentona), cortos y sin ruido, a 22 050 Hz, mono, 16 bits,
igual que los demás sonidos de Boti.

    python3 scripts/generar-sonidos-boti.py          → escribe todos los .wav en assets/sonidos
    python3 scripts/generar-sonidos-boti.py --faltantes → escribe solo los que todavía no existen (no toca los demás)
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


# ───────── sonidos del entorno: acompañan la hora, el carrito, los pedidos y la señal ─────────
A4, B4 = 440.00, 493.88
G4 = 392.00


def manana():
    """Amanece: campanitas que suben despacito, como el sol."""
    y = silencio(0.1)
    for i, f in enumerate([G5, C6, E6, G6]):
        y = sumar(y, tono(f, 0.6, CAMPANA, 6) * (0.8 + 0.07 * i), 0.13 * i)
    y = sumar(y, tono(C7, 0.7, CAJITA, 6) * 0.55, 0.52)
    return eco(y, 100, 0.26, 3)


def tarde():
    """Una marimba saltarina de mediodía: ta-ta-ta-ta."""
    y = silencio(0.1)
    for f, d in zip([E5, G5, A5, G5, C6], [0.0, 0.1, 0.2, 0.3, 0.42]):
        y = sumar(y, tono(f, 0.28, MARIMBA, 13), d)
    return eco(y, 70, 0.16, 1)


def noche():
    """Una cajita de música que se va quedando dormida."""
    y = silencio(0.2)
    for f, d in zip([E6, C6, G5, E5], [0.0, 0.17, 0.36, 0.58]):
        y = sumar(y, tono(f, 0.55, CAJITA, 6.5) * (1.0 - 0.1 * d), d)
    return eco(y, 110, 0.26, 2)


def carrito():
    """Algo cae al carrito: blup y una monedita."""
    y = silencio(0.3)
    y = sumar(y, barrido(380, 980, 0.085, 17), 0.0)
    y = sumar(y, tono(E6, 0.3, CAJITA, 11) * 0.7, 0.07)
    y = sumar(y, tono(A6, 0.35, CAJITA, 10) * 0.6, 0.13)
    return eco(y, 70, 0.18, 1)


def pedido():
    """¡Tu pedido va bien!: tres campanitas y un acorde."""
    y = silencio(0.1)
    for f, d in zip([C6, E6, G6], [0.0, 0.12, 0.24]):
        y = sumar(y, tono(f, 0.5, CAMPANA, 7), d)
    for f in (C6, E6, G6, C7):
        y = sumar(y, tono(f, 0.8, CAMPANA, 5.5) * 0.55, 0.4)
    return eco(y, 110, 0.22, 2)


def mensaje():
    """Llegó un mensaje: pip-pop."""
    y = silencio(0.25)
    y = sumar(y, barrido(700, 1400, 0.06, 22), 0.0)
    y = sumar(y, barrido(950, 1900, 0.07, 20) * 0.8, 0.09)
    return eco(y, 60, 0.15, 1)


def ups():
    """Ay, ups: dos notitas que se caen y un bwoop."""
    y = silencio(0.2)
    y = sumar(y, tono(G5, 0.3, SUAVE, 8, 0.01, 0.01), 0.0)
    y = sumar(y, tono(E5, 0.34, SUAVE, 8, 0.01, 0.012), 0.17)
    y = sumar(y, barrido(640, 300, 0.2, 9) * 0.7, 0.36)
    return eco(y, 80, 0.14, 1)


def conectado():
    """¡Volvió la señal!: tres blips que suben y un destello."""
    y = silencio(0.3)
    for f0, f1, d in [(560, 760, 0.0), (760, 1000, 0.09), (1000, 1400, 0.18)]:
        y = sumar(y, barrido(f0, f1, 0.07, 15), d)
    y = sumar(y, tono(C7, 0.45, CAJITA, 8) * 0.55, 0.3)
    y = sumar(y, tono(E7, 0.45, CAJITA, 9) * 0.35, 0.36)
    return eco(y, 90, 0.2, 2)


def sinsenal():
    """Se fue la señal: tres notas suaves que bajan."""
    y = silencio(0.2)
    for f, d, c in [(A5, 0.0, 7), (E5, 0.2, 6.5), (C5, 0.42, 5.5)]:
        y = sumar(y, tono(f, 0.6, SUAVE, c, 0.012, 0.006), d)
    return eco(y, 110, 0.2, 2)


def tienda():
    """La campanita de la puerta de una tiendita: tin-lin."""
    y = silencio(0.1)
    y = sumar(y, tono(C7, 0.6, CAMPANA, 8), 0.0)
    y = sumar(y, tono(G6, 0.8, CAMPANA, 6.5), 0.16)
    return eco(y, 95, 0.24, 2)


def oferta():
    """Hay una oferta: cha-ching con brillitos."""
    y = silencio(0.2)
    y = sumar(y, tono(G6, 0.3, CAMPANA, 12), 0.0)
    y = sumar(y, tono(C7, 0.6, CAMPANA, 8), 0.09)
    for i, f in enumerate([E7, C7, G6]):
        y = sumar(y, tono(f, 0.3, CAJITA, 12) * 0.4, 0.3 + 0.06 * i)
    return eco(y, 80, 0.2, 2)


# ───────── sonidos del juego «Boti al vuelo» ─────────
ESCALA_JUEGO = [C5, D5, E5, G5, A5, C6, D6, E6]


def nota_juego(i):
    """Una notita de pluck: cada cosa que Boti atrapa suena una nota más alta (do, re, mi, sol, la, do, re, mi)."""
    f = ESCALA_JUEGO[i]
    y = silencio(0.05)
    y = sumar(y, tono(f, 0.3, MARIMBA, 12), 0.0)
    y = sumar(y, tono(f * 2, 0.22, CAJITA, 16) * 0.25, 0.0)
    return eco(y, 55, 0.12, 1)


# ───────── paquetes de notas del juego (los «regalitos de Boti» que se abren al subir de rango) ─────────
# Son las mismas ocho notas de siempre (do, re, mi, sol, la, do, re, mi) con otro instrumento, así que suenan igual de bien juntas.
ARPA = [(1.0, 1.0, 1.0), (2.0, 0.55, 1.3), (3.0, 0.32, 1.8), (4.0, 0.2, 2.4), (5.0, 0.1, 3.0)]


def nota_cajita(i):
    """Cajita de música: notas muy chiquitas y brillantes que se quedan sonando un poquito."""
    f = ESCALA_JUEGO[i] * 2
    y = silencio(0.05)
    y = sumar(y, tono(f, 0.6, CAJITA, 6.5), 0.0)
    y = sumar(y, tono(f * 2, 0.3, CAJITA, 15) * 0.16, 0.0)
    return eco(y, 70, 0.2, 2)


def nota_campanas(i):
    """Campanitas: se alargan y se mezclan con la nota siguiente."""
    f = ESCALA_JUEGO[i] * 2
    y = silencio(0.05)
    y = sumar(y, tono(f, 0.75, CAMPANA, 5.2), 0.0)
    return eco(y, 90, 0.24, 2)


def nota_arpa(i):
    """Arpa: una cuerda pulsada, cálida y suave."""
    f = ESCALA_JUEGO[i]
    y = silencio(0.05)
    y = sumar(y, tono(f, 0.55, ARPA, 7.5, 0.006), 0.0)
    return eco(y, 60, 0.16, 1)


def nota_burbujas(i):
    """Burbujas: un «blup» que sube de tono, cada vez más alto."""
    f = ESCALA_JUEGO[i]
    y = silencio(0.05)
    y = sumar(y, barrido(f * 0.72, f * 1.45, 0.16, 16), 0.0)
    y = sumar(y, barrido(f * 1.44, f * 2.9, 0.1, 26) * 0.22, 0.01)
    return eco(y, 50, 0.14, 1)


def dorado():
    """Una estrella dorada: escalerita de brillitos."""
    y = silencio(0.1)
    for i, f in enumerate([C6, E6, G6, C7, E7, G6 * 2]):
        y = sumar(y, tono(f, 0.4, CAMPANA, 9) * (0.85 - 0.04 * i), 0.045 * i)
    return eco(y, 90, 0.26, 3)


def golpe():
    """Boti atrapó una nube: un bonk suavecito."""
    y = silencio(0.3)
    y = sumar(y, barrido(330, 140, 0.16, 17), 0.0)
    y = sumar(y, tono(196, 0.25, SUAVE, 14), 0.0) * 0.8
    return y


def fin():
    """Se acabó la partida: wah-wah-wah cute."""
    y = silencio(0.1)
    for f, d in zip([G5, E5, D5, C5], [0.0, 0.2, 0.4, 0.62]):
        y = sumar(y, tono(f, 0.4, SUAVE, 5.5, 0.012, 0.012), d)
    y = sumar(y, tono(G4, 0.5, SUAVE, 5), 0.62)
    return eco(y, 100, 0.2, 2)


def record():
    """¡Nuevo récord!: fanfarria de campanitas."""
    y = silencio(0.1)
    for f, d in zip([C5, E5, G5, C6, E6, G6], [0.0, 0.09, 0.18, 0.27, 0.36, 0.45]):
        y = sumar(y, tono(f, 0.4, CAMPANA, 8), d)
    for f in (C6, E6, G6, C7):
        y = sumar(y, tono(f, 0.5, CAMPANA, 6.5), 0.52)
    return eco(y, 90, 0.22, 2)


def nivel():
    """Subió de nivel: tres notas que suben."""
    y = silencio(0.1)
    for f, d in zip([C6, E6, G6], [0.0, 0.08, 0.16]):
        y = sumar(y, tono(f, 0.4, CAMPANA, 8), d)
    y = sumar(y, tono(C7, 0.4, CAJITA, 7) * 0.6, 0.26)
    return eco(y, 80, 0.2, 2)


# ───────── más sonidos para que Boti no suene siempre igual: uno por emoción nueva y varios «pop» para los toques ─────────
def jajaja():
    """Risa: cuatro notitas saltarinas, ja-ja-ja-ja."""
    y = silencio(0.1)
    for f, d in zip([E6, G6, E6, C6], [0.0, 0.1, 0.2, 0.3]):
        y = sumar(y, tono(f, 0.22, MARIMBA, 15, 0.004, 0.01), d)
    y = sumar(y, tono(G6, 0.3, CAJITA, 12) * 0.35, 0.42)
    return eco(y, 65, 0.16, 1)


def hmm():
    """Duda: «hmmm…» que sube como una pregunta."""
    y = silencio(0.2)
    y = sumar(y, barrido(330, 470, 0.26, 4.5, 0.02) * 0.7, 0.0)
    y = sumar(y, tono(A5, 0.5, SUAVE, 6, 0.012, 0.01), 0.3)
    return eco(y, 95, 0.18, 1)


def lengua():
    """Sacar la lengua: boing + plop travieso."""
    t = np.arange(int(SR * 0.32)) / SR
    f = 300 + 700 * np.sin(math.pi * np.minimum(1.0, t / 0.22))
    f = f * (1 + 0.04 * np.sin(2 * math.pi * 20 * t))
    fase = 2 * math.pi * np.cumsum(f) / SR
    y = np.sin(fase) * np.exp(-6 * t) * np.minimum(1.0, t / 0.006)
    y = np.concatenate([y, silencio(0.1)])
    y = sumar(y, barrido(500, 1500, 0.05, 22), 0.28)
    return y


def susto():
    """Susto: un iiik agudito que tiembla y se esconde."""
    y = silencio(0.2)
    y = sumar(y, barrido(900, 2300, 0.1, 9), 0.0)
    t = np.arange(int(SR * 0.4)) / SR
    temblor = np.sin(2 * math.pi * 2300 * t) * np.exp(-6 * t) * (0.55 + 0.45 * np.sin(2 * math.pi * 24 * t))
    y = sumar(y, temblor * 0.6, 0.09)
    y = sumar(y, barrido(1200, 380, 0.16, 11) * 0.5, 0.44)
    return y


def mareo():
    """Mareado: un silbido que se tambalea y baja, uuu-wiii-uuu."""
    t = np.arange(int(SR * 0.9)) / SR
    f = 880 * (1 - 0.35 * t / 0.9) * (1 + 0.12 * np.sin(2 * math.pi * 7 * t))
    fase = 2 * math.pi * np.cumsum(f) / SR
    y = (np.sin(fase) + 0.25 * np.sin(2 * fase)) * np.exp(-2.4 * t) * np.minimum(1.0, t / 0.012)
    return eco(y, 90, 0.16, 1)


def beso():
    """Beso: mua y dos corazoncitos."""
    y = silencio(0.2)
    y = sumar(y, barrido(500, 1700, 0.05, 28), 0.0)
    y = sumar(y, barrido(1700, 650, 0.07, 22) * 0.8, 0.05)
    y = sumar(y, tono(G6, 0.4, CAMPANA, 9) * 0.6, 0.2)
    y = sumar(y, tono(C7, 0.5, CAMPANA, 8) * 0.5, 0.31)
    return eco(y, 85, 0.2, 2)


def orgullo():
    """Orgulloso: ta-ta-taaan de campanitas."""
    y = silencio(0.1)
    y = sumar(y, tono(G5, 0.3, CAMPANA, 9), 0.0)
    y = sumar(y, tono(G5, 0.3, CAMPANA, 9), 0.13)
    for f in (C6, E6, G6):
        y = sumar(y, tono(f, 0.75, CAMPANA, 5.5) * 0.75, 0.27)
    return eco(y, 100, 0.22, 2)


def animo():
    """Ánimo: tres notas que suben y un acorde, ¡tú puedes!"""
    y = silencio(0.1)
    for f, d in zip([E5, G5, A5], [0.0, 0.09, 0.18]):
        y = sumar(y, tono(f, 0.25, MARIMBA, 13), d)
    for f in (C6, E6, G6):
        y = sumar(y, tono(f, 0.6, CAMPANA, 6.5) * 0.7, 0.3)
    return eco(y, 80, 0.2, 2)


def suspiro():
    """Aburrido: un suspiro largo que se va para abajo."""
    t = np.arange(int(SR * 0.9)) / SR
    f = 780 * np.exp(-0.55 * t) * (1 + 0.015 * np.sin(2 * math.pi * 5 * t))
    fase = 2 * math.pi * np.cumsum(f) / SR
    y = np.sin(fase) * np.exp(-2.8 * t) * np.minimum(1.0, t / 0.05)
    return eco(y, 110, 0.14, 1)


def fuerte():
    """Fuerte: arpegio rápido que sube, como cuando agarras un power-up."""
    y = silencio(0.1)
    for i, f in enumerate([C5, G5, C6, G6, C7]):
        y = sumar(y, tono(f, 0.3, MARIMBA, 12), 0.055 * i)
    y = sumar(y, tono(E7, 0.5, CAJITA, 8) * 0.5, 0.3)
    return eco(y, 75, 0.2, 2)


def pop1():
    y = silencio(0.2)
    y = sumar(y, barrido(520, 1400, 0.07, 20), 0.0)
    return eco(y, 55, 0.14, 1)


def pop2():
    y = silencio(0.2)
    y = sumar(y, barrido(720, 1900, 0.06, 24), 0.0)
    y = sumar(y, tono(E6, 0.18, CAJITA, 18) * 0.35, 0.02)
    return eco(y, 55, 0.14, 1)


def pop3():
    y = silencio(0.2)
    y = sumar(y, tono(E6, 0.22, MARIMBA, 15), 0.0)
    return eco(y, 60, 0.14, 1)


def pop4():
    y = silencio(0.2)
    y = sumar(y, tono(A5, 0.2, CAJITA, 14), 0.0)
    y = sumar(y, tono(E6, 0.25, CAJITA, 13) * 0.8, 0.08)
    return eco(y, 60, 0.15, 1)


def boing():
    """Un resorte: boing."""
    t = np.arange(int(SR * 0.4)) / SR
    f = 260 + 640 * np.sin(math.pi * np.minimum(1.0, t / 0.2)) ** 1.2
    f = f * (1 + 0.05 * np.sin(2 * math.pi * 17 * t) * np.exp(-3 * t))
    fase = 2 * math.pi * np.cumsum(f) / SR
    y = (np.sin(fase) + 0.2 * np.sin(2 * fase)) * np.exp(-7 * t) * np.minimum(1.0, t / 0.006)
    return y


def plink():
    y = silencio(0.2)
    y = sumar(y, tono(E7, 0.4, CAMPANA, 10), 0.0)
    return eco(y, 80, 0.2, 2)


def tintin():
    y = silencio(0.2)
    y = sumar(y, tono(C7, 0.35, CAMPANA, 11), 0.0)
    y = sumar(y, tono(C7 * 1.06, 0.45, CAMPANA, 9) * 0.85, 0.13)
    return eco(y, 80, 0.2, 2)


def chispa():
    """Chispitas que caen."""
    y = silencio(0.1)
    for i, f in enumerate([E7, C7, A6, G6, E6]):
        y = sumar(y, tono(f, 0.22, CAJITA, 16) * (0.9 - 0.12 * i), 0.045 * i)
    return eco(y, 70, 0.22, 2)


def silbido():
    """Un silbidito alegre: fiu-fiuuu."""
    t = np.arange(int(SR * 0.7)) / SR
    f = np.where(t < 0.18, 1300 + (t / 0.18) * 900, 2200 - ((t - 0.18) / 0.52) * 750)
    f = f * (1 + 0.014 * np.sin(2 * math.pi * 6 * t))
    fase = 2 * math.pi * np.cumsum(f) / SR
    y = np.sin(fase) * np.minimum(1.0, t / 0.03) * np.exp(-3.2 * t)
    return eco(y, 95, 0.14, 1)


def tada():
    """¡Tan-tan!: dos notas y un acorde de campanitas."""
    y = silencio(0.1)
    y = sumar(y, tono(G5, 0.25, MARIMBA, 12), 0.0)
    y = sumar(y, tono(C6, 0.25, MARIMBA, 12), 0.12)
    for f in (C6, E6, G6, C7):
        y = sumar(y, tono(f, 0.7, CAMPANA, 6) * 0.6, 0.26)
    return eco(y, 90, 0.22, 2)



SONIDOS = {
    'campanita': campanita,
    'burbuja': burbuja,
    'gotita': gotita,
    'estrella': estrella,
    'corazon': corazon,
    'arcoiris': arcoiris,
    'marimba': marimba,
    'cajita': cajita,
    # entorno
    'manana': manana,
    'tarde': tarde,
    'noche': noche,
    'carrito': carrito,
    'pedido': pedido,
    'mensaje': mensaje,
    'ups': ups,
    'conectado': conectado,
    'sinsenal': sinsenal,
    'tienda': tienda,
    'oferta': oferta,
    # juego
    **{f'nota{i + 1}': (lambda i=i: nota_juego(i)) for i in range(8)},
    # paquetes de notas (regalitos de Boti)
    **{f'cajita{i + 1}': (lambda i=i: nota_cajita(i)) for i in range(8)},
    **{f'campanas{i + 1}': (lambda i=i: nota_campanas(i)) for i in range(8)},
    **{f'arpa{i + 1}': (lambda i=i: nota_arpa(i)) for i in range(8)},
    **{f'burbujas{i + 1}': (lambda i=i: nota_burbujas(i)) for i in range(8)},
    'dorado': dorado,
    'golpe': golpe,
    'fin': fin,
    'record': record,
    'nivel': nivel,
    # más variedad: una por cada emoción nueva y varios para los toques
    'jajaja': jajaja,
    'hmm': hmm,
    'lengua': lengua,
    'susto': susto,
    'mareo': mareo,
    'beso': beso,
    'orgullo': orgullo,
    'animo': animo,
    'suspiro': suspiro,
    'fuerte': fuerte,
    'pop1': pop1,
    'pop2': pop2,
    'pop3': pop3,
    'pop4': pop4,
    'boing': boing,
    'plink': plink,
    'tintin': tintin,
    'chispa': chispa,
    'silbido': silbido,
    'tada': tada,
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
        print(f'Los {len(SONIDOS)} sonidos de esta carpeta están bien.')
    else:
        os.makedirs(CARPETA, exist_ok=True)
        solo_faltantes = '--faltantes' in sys.argv
        for nombre, hacer in SONIDOS.items():
            if solo_faltantes and os.path.exists(os.path.join(CARPETA, nombre + '.wav')):
                continue
            y = terminar(hacer())
            escribir(nombre, y)
            print(f'{nombre}.wav  {len(y) / SR:.2f} s')
        problemas = revisar()
        if problemas:
            print('Problemas:\n  · ' + '\n  · '.join(problemas))
            sys.exit(1)
