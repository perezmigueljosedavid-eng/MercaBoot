import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigation } from 'expo-router';
import { Confirmar } from './Dialogo';

/** Lo poco que se usa de la navegación (los tipos de expo-router no traen el aviso «beforeRemove»). */
interface Navegacion {
  addListener: (evento: 'beforeRemove', fn: (e: { data: { action: unknown }; preventDefault: () => void }) => void) => () => void;
  dispatch: (accion: unknown) => void;
}

/**
 * Avisa «¿Salir sin guardar?» cuando la persona se va de una pantalla con cambios escritos que no guardó
 * (con la flecha de la pantalla, el botón de atrás del teléfono o el de atrás del navegador).
 *
 * - `haySinGuardar`: si hay algo escrito que todavía no se guarda.
 * - Devuelve `dialogo` (se pone una vez dentro de la pantalla) y `soltar()` (se llama justo antes de salir a propósito, por ejemplo
 *   después de guardar con éxito, para que no pregunte).
 */
export function useSalirSinGuardar(haySinGuardar: boolean) {
  const navigation = useNavigation() as unknown as Navegacion;
  const libre = useRef(false);
  const [accion, setAccion] = useState<unknown>(null);

  useEffect(() => {
    const quitar = navigation.addListener('beforeRemove', (e) => {
      if (libre.current || !haySinGuardar) return;
      e.preventDefault();
      setAccion(e.data.action);
    });
    return quitar;
  }, [navigation, haySinGuardar]);

  const soltar = useCallback(() => {
    libre.current = true;
  }, []);

  const dialogo = (
    <Confirmar
      visible={accion !== null}
      titulo="¿Salir sin guardar?"
      texto="Escribiste cambios que todavía no guardas. Si sales ahora, se pierden."
      confirmar="Sí, salir"
      cancelar="Seguir editando"
      peligro
      onCancelar={() => setAccion(null)}
      onConfirmar={() => {
        const a = accion;
        libre.current = true;
        setAccion(null);
        if (a) navigation.dispatch(a);
      }}
    />
  );

  return { dialogo, soltar };
}
