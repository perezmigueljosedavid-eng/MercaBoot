import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** ¿La persona pidió «reducir movimiento» en su teléfono? Entonces las pantallas se quedan quietas y ya puestas. */
export function useSinMovimiento(): boolean {
  const [sin, setSin] = useState(false);
  useEffect(() => {
    let vivo = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((r) => vivo && setSin(!!r))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => setSin(!!v));
    return () => {
      vivo = false;
      sub.remove();
    };
  }, []);
  return sin;
}
