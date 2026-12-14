import React, { useMemo } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { ALTO_CARTEL, ANCHO_CARTEL, cartelSvg, type DatosCartel, type ModoCartel } from '../lib/cartel';
import { C } from './theme';

/**
 * La vista previa del cartel: es el mismo dibujo que se imprime (`cartelSvg`), en chiquito y con su sombra de hoja de papel.
 * Autor: José David Pérez Miguel
 */
export function CartelVista({ datos, modo, ancho }: { datos: DatosCartel; modo: ModoCartel; ancho: number }) {
  const xml = useMemo(() => cartelSvg({ id: datos.id, nombre: datos.nombre, giro: datos.giro }, modo, { paraPantalla: true, sinEntidades: true }), [datos.id, datos.nombre, datos.giro, modo]);
  const alto = Math.round((ancho * ALTO_CARTEL) / ANCHO_CARTEL);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Vista previa del cartel de ${datos.nombre}, ${modo === 'bn' ? 'en blanco y negro' : 'a color'}`}
      style={{
        width: ancho,
        height: alto,
        alignSelf: 'center',
        backgroundColor: C.white,
        borderRadius: 6,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: C.line,
        shadowColor: '#000',
        shadowOpacity: 0.14,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 5 },
        elevation: 5,
      }}
    >
      <SvgXml xml={xml} width={ancho} height={alto} />
    </View>
  );
}
