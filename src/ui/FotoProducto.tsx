import React from 'react';
import { Image } from 'react-native';
import type { Producto } from '../data/tipos';
import { useFotoProducto } from '../lib/fotos';
import { C } from './theme';

type DeProducto = Pick<Producto, 'id' | 'nombre' | 'categoria' | 'ingrediente' | 'tieneFoto' | 'fotoHuella'>;

/**
 * La foto de un producto, solo si la tiene. Sin foto no se muestra nada (sin iconos ni ilustraciones).
 * `size`: cuadrado de ese tamaño. `ancho`: ocupa todo el ancho con proporción de foto grande (detalle del producto).
 */
export function FotoProducto({ producto, size = 52, r = 12, ancho = false }: { producto: DeProducto; size?: number; r?: number; ancho?: boolean }) {
  const uri = useFotoProducto(producto);
  const forma = ancho ? { width: '100%' as const, aspectRatio: 1.6, borderRadius: 18 } : { width: size, height: size, borderRadius: r };
  if (uri) {
    return (
      <Image
        source={{ uri }}
        accessibilityLabel={`Foto de ${producto.nombre}`}
        resizeMode="cover"
        style={[forma, { backgroundColor: C.bg, flexShrink: 0 }]}
      />
    );
  }
  // Sin foto no se dibuja nada (ni iconos ni ilustraciones): el producto se ve con su nombre y su precio.
  return null;
}
