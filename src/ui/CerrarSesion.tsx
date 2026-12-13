import { router } from 'expo-router';
import React, { useState } from 'react';
import { useStore } from '../store';
import { Confirmar } from './Dialogo';
import { Btn } from './kit';

/**
 * El botón «Cerrar sesión» de los dos perfiles. Antes cerraba la sesión de un solo toque (y era fácil tocarlo sin querer);
 * ahora primero pregunta y explica qué pasa: se dejan de recibir los avisos en este teléfono y para volver hay que entrar de nuevo.
 * Autor: José David Pérez Miguel
 */
export function CerrarSesion({ rol }: { rol: 'cliente' | 'comerciante' }) {
  const { salir } = useStore();
  const [preguntando, setPreguntando] = useState(false);
  const texto =
    rol === 'comerciante'
      ? 'Tu negocio, tus productos y tus pedidos se quedan guardados en tu cuenta. Pero mientras estés fuera NO te llegarán avisos de pedidos nuevos ni mensajes en este teléfono, y tus clientes no sabrán que no los ves. Para volver tendrás que entrar con tu correo o con Google.'
      : 'Tus pedidos, favoritos y reseñas se quedan guardados en tu cuenta. Mientras estés fuera no te llegarán avisos de tus pedidos ni mensajes en este teléfono. Para volver tendrás que entrar con tu correo o con Google.';
  return (
    <>
      <Btn label="Cerrar sesión" variant="danger" h={52} size={15} onPress={() => setPreguntando(true)} />
      <Confirmar
        visible={preguntando}
        titulo="¿Cerrar sesión?"
        texto={texto}
        confirmar="Sí, cerrar sesión"
        cancelar="Quedarme"
        peligro
        onCancelar={() => setPreguntando(false)}
        onConfirmar={() => {
          setPreguntando(false);
          void salir();
          router.replace('/');
        }}
      />
    </>
  );
}
