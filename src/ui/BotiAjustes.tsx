import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useBoti } from '../lib/boti';
import { abiertosCon, REGALOS } from '../lib/regalitos';
import { useRegalitos } from '../lib/regalitosEstado';
import { Boti } from './Boti';
import { Card, Toggle } from './kit';
import { T } from './T';
import { C } from './theme';

function Fila({ titulo, texto, valor, onChange, activa = true }: { titulo: string; texto: string; valor: boolean; onChange: (v: boolean) => void; activa?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: activa ? 1 : 0.45 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={14} weight={700}>
          {titulo}
        </T>
        <T size={12} lh={1.4} color={C.muted}>
          {texto}
        </T>
      </View>
      <Toggle value={valor} onChange={activa ? onChange : () => {}} label={titulo} />
    </View>
  );
}

/** Para la pantalla de Perfil: la persona decide cómo quiere a Boti. */
export function BotiAjustes() {
  const { ajustes, cambiar, decir } = useBoti();
  const { record } = useRegalitos();
  const abiertos = abiertosCon(record).length;
  return (
    <Card style={{ gap: 14, padding: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Boti pose={ajustes.activo ? 'saludo' : 'dormido'} size={74} />
        <View style={{ flex: 1, gap: 3 }}>
          <T size={16} weight={800}>
            Boti, tu mascota
          </T>
          <T size={12.5} lh={1.4} color={C.muted}>
            {ajustes.activo ? 'Te da pistas, se mueve y juega contigo. Tócalo para ver qué hace.' : 'Está dormido. Actívalo cuando quieras que vuelva a acompañarte.'}
          </T>
        </View>
      </View>
      <Fila titulo="Boti activo" texto="Apagado, Boti no se mueve y no te acompaña." valor={ajustes.activo} onChange={(v) => cambiar({ activo: v })} />
      <Fila
        titulo="Que me acompañe"
        texto="Boti flota en la pantalla. Puedes arrastrarlo a otro lugar."
        valor={ajustes.compania}
        activa={ajustes.activo}
        onChange={(v) => {
          cambiar({ compania: v });
          if (v) setTimeout(() => decir('¡Aquí estoy otra vez! Tócame si quieres una pista.', { pose: 'saludo', emocion: 'alegre' }), 400);
        }}
      />
      <Fila titulo="Sonidos suaves" texto="Campanitas, burbujas y otros sonidos muy bajitos: al tocarlo, al agregar al carrito, cuando cambia tu pedido…" valor={ajustes.sonidos} activa={ajustes.activo} onChange={(v) => cambiar({ sonidos: v })} />
      <Fila
        titulo="Consejos y recomendaciones"
        texto="Boti te ayuda según la hora, la pantalla y lo que pasa en tu cuenta: tiendas abiertas, pedidos listos, tu carrito…"
        valor={ajustes.consejos}
        activa={ajustes.activo && ajustes.compania}
        onChange={(v) => cambiar({ consejos: v })}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Jugar Boti al vuelo, un juego que funciona sin internet"
        onPress={() => router.push('/juego')}
        style={{ minHeight: 48, borderRadius: 14, backgroundColor: C.greenTint, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
      >
        <View style={{ flex: 1, gap: 1 }}>
          <T size={14} weight={800} color={C.greenDark}>
            Jugar «Boti al vuelo»
          </T>
          <T size={12} color={C.muted}>
            Funciona sin internet. ¿Cuánto récord haces?
          </T>
        </View>
        <T size={18} weight={700} color={C.greenDark}>
          ›
        </T>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Regalitos de Boti: ${abiertos} de ${REGALOS.length} abiertos. Sombreros, cielos y sonidos que se abren jugando`}
        onPress={() => router.push('/regalitos')}
        style={{ minHeight: 48, borderRadius: 14, backgroundColor: C.amberTint, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
      >
        <View style={{ flex: 1, gap: 1 }}>
          <T size={14} weight={800} color={C.amberDeep}>
            Regalitos de Boti
          </T>
          <T size={12} color={C.muted}>
            {abiertos} de {REGALOS.length} abiertos: sombreros, cielos y sonidos.
          </T>
        </View>
        <T size={18} weight={700} color={C.amberDeep}>
          ›
        </T>
      </Pressable>
    </Card>
  );
}
