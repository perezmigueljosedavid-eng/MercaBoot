import React from 'react';
import { View } from 'react-native';
import { diaDeHoy, selloDe, textoDeSello, type EstadoRacha, type Sello } from '../lib/rachaNegocio';
import { Icon } from './Icon';
import { T } from './T';
import { C } from './theme';

/**
 * El sello «Al día» que ven los clientes en los negocios cuyo comerciante mantiene su lista actualizada varios días seguidos
 * (ver `lib/rachaNegocio.ts`). Con la racha rota o sin ella, no se muestra nada: nadie queda mal por no tenerlo.
 * Autor: José David Pérez Miguel
 */

/** Verde para los primeros niveles y ámbar para los de más confianza. */
function acento(s: Sello) {
  return s.nivel.desde >= 14 ? { bg: C.amberTint, fg: C.amberText, aro: C.amber, icono: 'star' as const } : { bg: C.greenTint, fg: C.greenDark, aro: C.green, icono: 'check' as const };
}

/** Lo que dice el sello de un negocio (o `null`). Para pruebas y para quien necesite solo el dato. */
export const selloDelNegocio = (racha: EstadoRacha | undefined, hoy: string = diaDeHoy()): Sello | null => (racha ? selloDe(racha, hoy) : null);

/** Chiquito, para las tarjetas de la lista de negocios. */
export function SelloChico({ sello }: { sello: Sello }) {
  const a = acento(sello);
  return (
    <View
      accessible
      accessibilityLabel={`Negocio al día: ${textoDeSello(sello)}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2, paddingLeft: 6, paddingRight: 8, borderRadius: 6, backgroundColor: a.bg }}
    >
      <Icon name={a.icono} size={12} color={a.fg} />
      <T size={12} weight={700} color={a.fg}>
        Al día
      </T>
    </View>
  );
}

/** Más grande, para la pantalla del negocio: dice qué nivel tiene y desde cuándo. */
export function SelloGrande({ sello }: { sello: Sello }) {
  const a = acento(sello);
  return (
    <View
      accessible
      accessibilityLabel={`${sello.nivel.nombre}. ${textoDeSello(sello)}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: a.bg }}
    >
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.white, borderWidth: 2.5, borderColor: a.aro, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={a.icono} size={20} color={a.fg} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <T size={14} weight={800} color={a.fg}>
          {sello.nivel.nombre === 'Al día' ? 'Negocio al día' : `Negocio al día · ${sello.nivel.nombre}`}
        </T>
        <T size={12.5} lh={1.35} color={a.fg}>
          {textoDeSello(sello)}
        </T>
      </View>
    </View>
  );
}
