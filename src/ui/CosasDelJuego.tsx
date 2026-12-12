import React from 'react';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { TipoCosa } from '../lib/juegoBoti';

/**
 * Los dibujitos de «Boti al vuelo»: cada cosa que cae es kawaii (con ojitos y cachetes). Todo está dibujado aquí con trazos, sin
 * imágenes ni nada de internet, así el juego funciona sin conexión. Cada una cabe en un cuadro de 48 × 48.
 * Autor: José David Pérez Miguel
 */

const TINTA = '#2A2230';
const CACHETE = '#FF8FA3';

/** Ojitos, cachetes y sonrisa de las cosas buenas. */
function Cara({ x = 24, y = 26, k = 1, enojada = false, boca = 'sonrisa' }: { x?: number; y?: number; k?: number; enojada?: boolean; boca?: 'sonrisa' | 'abierta' | 'o' }) {
  return (
    <G>
      <Circle cx={x - 6 * k} cy={y} r={2.1 * k} fill={TINTA} />
      <Circle cx={x + 6 * k} cy={y} r={2.1 * k} fill={TINTA} />
      <Circle cx={x - 5.4 * k} cy={y - 0.8 * k} r={0.7 * k} fill="#FFFFFF" />
      <Circle cx={x + 6.6 * k} cy={y - 0.8 * k} r={0.7 * k} fill="#FFFFFF" />
      {enojada ? (
        <Path d={`M${x - 10 * k} ${y - 5 * k} L${x - 3 * k} ${y - 2.4 * k} M${x + 10 * k} ${y - 5 * k} L${x + 3 * k} ${y - 2.4 * k}`} stroke={TINTA} strokeWidth={1.8 * k} strokeLinecap="round" />
      ) : (
        <>
          <Ellipse cx={x - 10 * k} cy={y + 3.6 * k} rx={2.6 * k} ry={1.7 * k} fill={CACHETE} opacity={0.7} />
          <Ellipse cx={x + 10 * k} cy={y + 3.6 * k} rx={2.6 * k} ry={1.7 * k} fill={CACHETE} opacity={0.7} />
        </>
      )}
      {boca === 'sonrisa' ? (
        <Path d={`M${x - 2.8 * k} ${y + 4 * k} Q${x} ${y + 7.2 * k} ${x + 2.8 * k} ${y + 4 * k}`} stroke={TINTA} strokeWidth={1.7 * k} fill="none" strokeLinecap="round" />
      ) : boca === 'abierta' ? (
        <Path d={`M${x - 3 * k} ${y + 3.6 * k} Q${x} ${y + 9 * k} ${x + 3 * k} ${y + 3.6 * k} Z`} fill={TINTA} />
      ) : (
        <Path d={`M${x - 3.2 * k} ${y + 7 * k} Q${x} ${y + 3.6 * k} ${x + 3.2 * k} ${y + 7 * k}`} stroke={TINTA} strokeWidth={1.8 * k} fill="none" strokeLinecap="round" />
      )}
    </G>
  );
}

function Dibujo({ tipo }: { tipo: TipoCosa }) {
  switch (tipo) {
    case 'tomate':
      return (
        <>
          <Circle cx={24} cy={28} r={16.5} fill="#F2564F" stroke="#C73B36" strokeWidth={2} />
          <Ellipse cx={17.5} cy={20.5} rx={4.6} ry={2.8} fill="#FFFFFF" opacity={0.35} transform="rotate(-30 17.5 20.5)" />
          <Path d="M24 12 L19 7.5 L22.6 9.6 L24 5.4 L25.4 9.6 L29 7.5 Z" fill="#4FA655" stroke="#2F7A3B" strokeWidth={1.4} strokeLinejoin="round" />
          <Path d="M13 13.5 Q18.5 9.5 24 12.5 Q29.5 9.5 35 13.5 Q30 16.5 24 14.5 Q18 16.5 13 13.5 Z" fill="#4FA655" stroke="#2F7A3B" strokeWidth={1.4} strokeLinejoin="round" />
          <Cara y={29} />
        </>
      );
    case 'quesillo':
      return (
        <>
          <Circle cx={24} cy={26} r={17} fill="#FFF3C9" stroke="#E4C26A" strokeWidth={2} />
          <Path d="M10 24 Q24 14 38 24 M9.4 30 Q24 21 38.6 30 M12 36 Q24 28 36 36" fill="none" stroke="#EBCB7A" strokeWidth={1.6} strokeLinecap="round" />
          <Path d="M24 9.5 Q22 4 27 4.5 Q30 5 28.5 8" fill="none" stroke="#E4C26A" strokeWidth={2.2} strokeLinecap="round" />
          <Cara y={27} />
        </>
      );
    case 'tortilla':
      return (
        <>
          <Circle cx={24} cy={25} r={18} fill="#F6D98F" stroke="#D5A13F" strokeWidth={2} />
          <Circle cx={12} cy={21} r={2.2} fill="#E3B25B" />
          <Circle cx={36} cy={30} r={2.6} fill="#E3B25B" />
          <Circle cx={31} cy={13} r={1.8} fill="#E3B25B" />
          <Circle cx={15} cy={36} r={1.9} fill="#E3B25B" />
          <Cara y={25} />
        </>
      );
    case 'pan':
      return (
        <>
          <Path d="M6 34 Q6 12 24 12 Q42 12 42 34 Z" fill="#EBA44C" stroke="#B8742A" strokeWidth={2} strokeLinejoin="round" />
          <Path d="M4 34 H44 Q44 40 38 40 H10 Q4 40 4 34 Z" fill="#D88C35" stroke="#B8742A" strokeWidth={2} strokeLinejoin="round" />
          <Path d="M12 20 Q24 14 36 20 M10 26 Q24 19 38 26" fill="none" stroke="#FFD27A" strokeWidth={1.6} strokeLinecap="round" opacity={0.8} />
          <Circle cx={17} cy={16.8} r={0.9} fill="#FFF3CF" />
          <Circle cx={30} cy={16.4} r={0.9} fill="#FFF3CF" />
          <Circle cx={24} cy={14.6} r={0.9} fill="#FFF3CF" />
          <Cara y={30} k={0.9} />
        </>
      );
    case 'limon':
      return (
        <G transform="rotate(-18 24 24)">
          <Path d="M5 24 Q4 22.6 6.4 21.8 Q9 12 24 12 Q39 12 41.6 21.8 Q44 22.6 43 24 Q44 25.4 41.6 26.2 Q39 36 24 36 Q9 36 6.4 26.2 Q4 25.4 5 24 Z" fill="#FFE55C" stroke="#D8B71F" strokeWidth={2} strokeLinejoin="round" />
          <Ellipse cx={17} cy={17.6} rx={4} ry={2} fill="#FFFFFF" opacity={0.4} />
          <Cara y={25} k={0.95} />
        </G>
      );
    case 'huevo':
      return (
        <>
          <Path d="M24 6 C34 6 39 21 39 29 C39 38.5 32 43 24 43 C16 43 9 38.5 9 29 C9 21 14 6 24 6 Z" fill="#FFFBEF" stroke="#E2CFA3" strokeWidth={2} />
          <Ellipse cx={17.5} cy={19} rx={3.2} ry={5} fill="#FFFFFF" opacity={0.7} transform="rotate(14 17.5 19)" />
          <Cara y={30} />
        </>
      );
    case 'mango':
      return (
        <G transform="rotate(-12 24 26)">
          <Path d="M10 28 C8 14 22 8 33 12 C42 15 43 30 34 38 C26 45 12 42 10 28 Z" fill="#FFB347" stroke="#D9822B" strokeWidth={2} strokeLinejoin="round" />
          <Path d="M33 12 C42 15 43 30 34 38 C38 28 36 18 33 12 Z" fill="#F2705A" opacity={0.7} />
          <Path d="M24 10.5 Q28 4 34 6 Q31 11.5 24 10.5 Z" fill="#4FA655" stroke="#2F7A3B" strokeWidth={1.4} strokeLinejoin="round" />
          <Cara x={22} y={27} k={0.95} />
        </G>
      );
    case 'aguacate':
      return (
        <>
          <Path d="M24 5 C30 5 32 13 35 19 C41 25 41 40 24 43 C7 40 7 25 13 19 C16 13 18 5 24 5 Z" fill="#7DB84A" stroke="#4F8A2E" strokeWidth={2} strokeLinejoin="round" />
          <Path d="M24 11 C28 11 29.6 17 32 21.4 C36.6 26 36 37 24 39.4 C12 37 11.4 26 16 21.4 C18.4 17 20 11 24 11 Z" fill="#DDEB8E" />
          <Circle cx={24} cy={32} r={5.6} fill="#9A6A43" stroke="#7B4F2E" strokeWidth={1.4} />
          <Circle cx={22.4} cy={30.4} r={1.4} fill="#C99A6E" />
          <Cara y={23} k={0.85} />
        </>
      );
    case 'nube':
      return (
        <>
          <Path d="M13 36 Q4 36 5 28 Q6 22 13 22 Q13 12 24 12 Q34 12 35 21 Q44 21 43 29 Q42 36 34 36 Z" fill="#8E9AB3" stroke="#5F6B85" strokeWidth={2} strokeLinejoin="round" />
          <Path d="M10 25 Q13 22.6 17 23" fill="none" stroke="#B5BED2" strokeWidth={1.8} strokeLinecap="round" />
          <Path d="M27 36 L23 43 L27.4 41.6 L25 47 L32 39 L27.6 40.4 L30.4 36 Z" fill="#FFD84D" stroke="#D9A91F" strokeWidth={1} strokeLinejoin="round" />
          <Cara y={26} enojada boca="o" />
        </>
      );
    case 'estrella':
      return (
        <>
          <Defs>
            <LinearGradient id="oro" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FFE27A" />
              <Stop offset="1" stopColor="#FFB62E" />
            </LinearGradient>
          </Defs>
          <Path d="M24 3.5 L29.9 16.2 L43.8 17.9 L33.5 27.4 L36.2 41.2 L24 34.4 L11.8 41.2 L14.5 27.4 L4.2 17.9 L18.1 16.2 Z" fill="url(#oro)" stroke="#D9921A" strokeWidth={2} strokeLinejoin="round" />
          <Cara y={24} k={0.95} />
          <Path d="M40 6 V12 M37 9 H43" stroke="#FFE27A" strokeWidth={2} strokeLinecap="round" />
        </>
      );
    case 'corazon':
      return (
        <>
          <Path d="M24 41 C8 30 5 22 5 16 C5 10 9.5 6.5 15 6.5 C19 6.5 22.4 8.6 24 12 C25.6 8.6 29 6.5 33 6.5 C38.5 6.5 43 10 43 16 C43 22 40 30 24 41 Z" fill="#F4708B" stroke="#C94463" strokeWidth={2} strokeLinejoin="round" />
          <Ellipse cx={14} cy={14} rx={3.6} ry={2.2} fill="#FFFFFF" opacity={0.45} transform="rotate(-30 14 14)" />
          <Cara y={20} k={0.95} />
        </>
      );
  }
}

/** Una cosa que cae. `tam` es el ancho y el alto en píxeles. */
export const CosaDelJuego = React.memo(function CosaDelJuego({ tipo, tam }: { tipo: TipoCosa; tam: number }) {
  return (
    <Svg width={tam} height={tam} viewBox="0 0 48 48">
      <Dibujo tipo={tipo} />
    </Svg>
  );
});

/** Un corazón de vida (lleno o vacío) para el marcador. */
export const VidaDelJuego = React.memo(function VidaDelJuego({ llena, tam }: { llena: boolean; tam: number }) {
  return (
    <Svg width={tam} height={tam} viewBox="0 0 48 48">
      <Path
        d="M24 41 C8 30 5 22 5 16 C5 10 9.5 6.5 15 6.5 C19 6.5 22.4 8.6 24 12 C25.6 8.6 29 6.5 33 6.5 C38.5 6.5 43 10 43 16 C43 22 40 30 24 41 Z"
        fill={llena ? '#F4708B' : 'rgba(255,255,255,0.35)'}
        stroke={llena ? '#C94463' : '#FFFFFF'}
        strokeWidth={3}
        strokeLinejoin="round"
      />
    </Svg>
  );
});

/** Un toldo de mercado (rayas verdes y blancas con festón) para el borde de arriba de la pantalla del juego. */
export const ToldoDelJuego = React.memo(function ToldoDelJuego({ ancho, alto }: { ancho: number; alto: number }) {
  const franjas = 10;
  const w = ancho / franjas;
  return (
    <Svg width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`}>
      {Array.from({ length: franjas }, (_, i) => {
        const x = i * w;
        const color = i % 2 === 0 ? '#1F7A4D' : '#FFFFFF';
        return (
          <G key={i}>
            <Rect x={x} y={0} width={w + 0.6} height={alto - w * 0.45} fill={color} />
            <Path d={`M${x} ${alto - w * 0.45} Q${x + w / 2} ${alto + w * 0.15} ${x + w + 0.6} ${alto - w * 0.45} Z`} fill={color} />
          </G>
        );
      })}
      <Rect x={0} y={0} width={ancho} height={3} fill="rgba(0,0,0,0.08)" />
    </Svg>
  );
});
