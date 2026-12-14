import React from 'react';
import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { PoseBoti } from './Boti';

/**
 * Los accesorios de Boti (sus «regalitos» para la cabeza y la cara). Están dibujados en el mismo lienzo que Boti
 * (`viewBox="-20 -24 160 160"`, con la bolsa en x 20 a 100 y y 36 a 112), con el mismo trazo grueso, para que se vean como
 * parte de él. Boti los pone dentro de su propio SVG; aquí solo viven los dibujos y las reglas de cuándo se ven.
 * Autor: José David Pérez Miguel
 */

/** Los que van en la cabeza: se mecen con las asas. */
const DE_CABEZA: ReadonlySet<string> = new Set(['monio', 'flores', 'corona']);
/** Las poses que ya traen gorro o sombrero (un gorro de cocinero, un sombrero de palma, un gorrito de fiesta). */
const POSES_CON_GORRO: ReadonlySet<string> = new Set(['cocina', 'palma', 'fiesta']);

export const esDeCabeza = (id: string | null | undefined): boolean => !!id && DE_CABEZA.has(id);

/** ¿Se ve este accesorio con esta pose? Con un gorro puesto no se encimaría otra cosa en la cabeza, y los lentes se quitan con la lupa. */
export function seVeAccesorio(id: string | null | undefined, pose: PoseBoti): boolean {
  if (!id || id === 'ninguno') return false;
  if (esDeCabeza(id)) return !POSES_CON_GORRO.has(pose);
  if (id === 'lentes') return pose !== 'lupa';
  return false;
}

const ROSA = '#F47C8C';
const ROSA_CLARO = '#F9A8B4';
const ORO = '#F2B33D';
const ORO_CLARO = '#FFD978';
const CREMA = '#FFF3D6';

/** El dibujo de un accesorio (solo los elementos del SVG). `trazo` es el color del contorno de Boti. */
export function ArteDeAccesorio({ id, trazo }: { id: string; trazo: string }): React.ReactElement | null {
  switch (id) {
    case 'monio':
      // Un moño de lunares en la esquina de arriba, inclinado.
      return (
        <G transform="translate(30 41) rotate(-18)">
          <Path d="M-1 3 L-9 14 L-3.4 12.6 L0.4 5.5 Z" fill={ROSA} stroke={trazo} strokeWidth={2.2} strokeLinejoin="round" />
          <Path d="M1 3 L9 14 L3.4 12.6 L-0.4 5.5 Z" fill={ROSA} stroke={trazo} strokeWidth={2.2} strokeLinejoin="round" />
          <Path d="M0 0 C-4 -10 -16 -12 -18 -4 C-19 4 -8 9 0 0 Z" fill={ROSA_CLARO} stroke={trazo} strokeWidth={2.6} strokeLinejoin="round" />
          <Path d="M0 0 C4 -10 16 -12 18 -4 C19 4 8 9 0 0 Z" fill={ROSA_CLARO} stroke={trazo} strokeWidth={2.6} strokeLinejoin="round" />
          <Circle cx={-11} cy={-3} r={1.7} fill="#FFFFFF" />
          <Circle cx={-6.8} cy={1.4} r={1.3} fill="#FFFFFF" />
          <Circle cx={11} cy={-3} r={1.7} fill="#FFFFFF" />
          <Circle cx={6.8} cy={1.4} r={1.3} fill="#FFFFFF" />
          <Circle cx={0} cy={0} r={4.4} fill={ROSA} stroke={trazo} strokeWidth={2.6} />
          <Path d="M-2 -1.6 Q0 -3 2 -1.6" stroke="#FFFFFF" strokeWidth={1.3} strokeLinecap="round" fill="none" opacity={0.8} />
        </G>
      );
    case 'lentes':
      // Lentes de sol redondeados con un brillito; se quedan sobre los ojos.
      return (
        <G>
          <Path d="M36 63 L26 61.5 M84 63 L94 61.5" stroke={trazo} strokeWidth={3} strokeLinecap="round" />
          <Path d="M55 63.5 Q60 60 65 63.5" stroke={trazo} strokeWidth={3.2} fill="none" strokeLinecap="round" />
          <Rect x={35.5} y={57.5} width={21} height={17} rx={7.5} fill="#1F3D32" stroke={trazo} strokeWidth={3} opacity={0.94} />
          <Rect x={63.5} y={57.5} width={21} height={17} rx={7.5} fill="#1F3D32" stroke={trazo} strokeWidth={3} opacity={0.94} />
          <Path d="M40 63 Q42 60.6 46 60.2" stroke="#FFFFFF" strokeWidth={2.2} fill="none" strokeLinecap="round" opacity={0.85} />
          <Path d="M68 63 Q70 60.6 74 60.2" stroke="#FFFFFF" strokeWidth={2.2} fill="none" strokeLinecap="round" opacity={0.85} />
          <Path d="M44 70.6 L49 66.2 M72 70.6 L77 66.2" stroke={ORO} strokeWidth={2} strokeLinecap="round" opacity={0.9} />
        </G>
      );
    case 'flores': {
      // Una guirnalda sobre el borde de arriba, con flores de colores y hojitas.
      const flor = (x: number, y: number, k: number, color: string) => (
        <G key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${k})`}>
          {[0, 72, 144, 216, 288].map((a) => (
            <Circle key={a} cx={Math.sin((a * Math.PI) / 180) * 3.6} cy={-Math.cos((a * Math.PI) / 180) * 3.6} r={3} fill={color} stroke={trazo} strokeWidth={1.2} />
          ))}
          <Circle cx={0} cy={0} r={2.3} fill={ORO} stroke={trazo} strokeWidth={1.1} />
        </G>
      );
      const hoja = (x: number, y: number, giro: number) => (
        <Ellipse key={`h${x}`} cx={x} cy={y} rx={5.2} ry={2.5} fill="#5FBF86" stroke={trazo} strokeWidth={1.4} transform={`rotate(${giro} ${x} ${y})`} />
      );
      return (
        <G>
          <Path d="M20 45 Q40 33 60 37 Q80 33 100 45" stroke={trazo} strokeWidth={3.4} fill="none" strokeLinecap="round" />
          {hoja(35.5, 37.4, -30)}
          {hoja(52, 33.2, -8)}
          {hoja(68, 33.2, 8)}
          {hoja(84.5, 37.4, 30)}
          {flor(24, 44.5, 1.05, ROSA)}
          {flor(42, 37, 1.1, '#FFFFFF')}
          {flor(60, 34.8, 1.2, ORO_CLARO)}
          {flor(78, 37, 1.1, '#C8A9F5')}
          {flor(96, 44.5, 1.05, ROSA)}
        </G>
      );
    }
    case 'corona':
      // Una corona dorada con gemas, sobre las asas.
      return (
        <G transform="rotate(-4 60 14)">
          <Path d="M41 25 L38.5 5.5 L50.5 14.5 L60 0.5 L69.5 14.5 L81.5 5.5 L79 25 Z" fill={ORO} stroke={trazo} strokeWidth={3.6} strokeLinejoin="round" />
          <Path d="M43.5 21.4 H76.5" stroke={ORO_CLARO} strokeWidth={2.6} strokeLinecap="round" />
          <Circle cx={60} cy={15.6} r={3.1} fill={ROSA} stroke={trazo} strokeWidth={1.4} />
          <Circle cx={49.4} cy={18.4} r={1.8} fill="#7CC4F2" stroke={trazo} strokeWidth={1} />
          <Circle cx={70.6} cy={18.4} r={1.8} fill="#7CC4F2" stroke={trazo} strokeWidth={1} />
          <Circle cx={38.5} cy={5.5} r={3} fill={CREMA} stroke={trazo} strokeWidth={2.2} />
          <Circle cx={60} cy={0.5} r={3.3} fill={CREMA} stroke={trazo} strokeWidth={2.2} />
          <Circle cx={81.5} cy={5.5} r={3} fill={CREMA} stroke={trazo} strokeWidth={2.2} />
          <Path d="M90 4 L91.6 8.4 L96 10 L91.6 11.6 L90 16 L88.4 11.6 L84 10 L88.4 8.4 Z" fill={CREMA} stroke={trazo} strokeWidth={1.2} strokeLinejoin="round" />
        </G>
      );
    default:
      return null;
  }
}
