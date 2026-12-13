import React, { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { URL_PRIVACIDAD } from '../config';
import type { Rol } from '../data/tipos';
import { verDestino } from '../lib/enlaces';
import { useStore } from '../store';
import { T } from './T';
import { C } from './theme';

/**
 * «Continuar con Google»: la persona entra (o crea su cuenta) con la cuenta de Google que ya tiene en el teléfono, sin inventar
 * otra contraseña. Si venía a abrir su negocio, termina en la pantalla para registrarlo.
 * Autor: José David Pérez Miguel
 */
export function BotonGoogle({ rol, texto = 'Continuar con Google' }: { rol?: Rol; texto?: string }) {
  const { entrarConGoogle } = useStore();
  const [cargando, setCargando] = useState(false);
  // «Abriendo Google…» mientras se elige la cuenta; «Entrando…» cuando ya se volvió a la app y se termina de entrar
  const [entrando, setEntrando] = useState(false);
  const [error, setError] = useState('');

  async function entrar() {
    if (cargando) return;
    setError('');
    setEntrando(false);
    setCargando(true);
    const err = await entrarConGoogle(rol, () => setEntrando(true));
    setCargando(false);
    setEntrando(false);
    if (err === null) {
      // Un comerciante nuevo registra su negocio; los demás entran directo (la pantalla de inicio manda a cada cuenta a su modo).
      if (rol === 'comerciante') router.replace('/abrir-negocio');
      else router.replace(rol === 'cliente' ? (verDestino() ?? '/') : '/');
      return;
    }
    // '' = la persona cerró la ventana de Google: no hay nada que decirle.
    if (err) setError(err);
  }

  return (
    <View style={{ gap: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={texto}
        accessibilityState={{ disabled: cargando, busy: cargando }}
        onPress={entrar}
        style={({ pressed }) => ({
          height: 54,
          borderRadius: 14,
          backgroundColor: C.white,
          borderWidth: 1,
          borderColor: C.input,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          opacity: cargando ? 0.55 : pressed ? 0.85 : 1,
        })}
      >
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
          <T size={16} weight={800} color="#4285F4" style={{ marginTop: -1 }}>
            G
          </T>
        </View>
        <T size={16} weight={700}>
          {cargando ? (entrando ? 'Entrando…' : 'Abriendo Google…') : texto}
        </T>
      </Pressable>
      {error ? (
        <T size={14} weight={600} color={C.red} accessibilityRole="alert">
          {error}
        </T>
      ) : null}
      <T size={12} lh={1.4} color={C.muted} style={{ textAlign: 'center' }}>
        Al continuar aceptas la{' '}
        <T size={12} weight={700} color={C.green} accessibilityRole="link" onPress={() => void Linking.openURL(URL_PRIVACIDAD).catch(() => {})}>
          política de privacidad
        </T>{' '}
        y las{' '}
        <T size={12} weight={700} color={C.green} accessibilityRole="link" onPress={() => router.push('/acerca-de')}>
          reglas de la comunidad
        </T>
        .
      </T>
    </View>
  );
}
