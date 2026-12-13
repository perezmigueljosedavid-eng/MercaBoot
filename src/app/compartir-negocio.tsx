import React, { useState } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import { Redirect } from 'expo-router';
import { MODOS_CARTEL, type ModoCartel } from '../lib/cartel';
import { compartirCartelPdf, compartirNegocio, compartirPorWhatsApp, copiarEnlace, imprimirCartel } from '../lib/compartir';
import { enlaceDeNegocio } from '../lib/enlaces';
import { useStore } from '../store';
import { CartelVista } from '../ui/CartelVista';
import { BackBtn, Btn, Card, Chip, Screen } from '../ui/kit';
import { T } from '../ui/T';
import { C } from '../ui/theme';

/**
 * «Comparte tu negocio»: un cartel bonito (hoja carta, con Boti y el QR de tu negocio, a color o en blanco y negro) para imprimir y
 * pegar en el escaparate, y el enlace para mandarlo por WhatsApp. Quien toca el enlace o lee el QR ve tu negocio al instante.
 * Lo que se imprime es SOLO el cartel: nada de los botones ni los textos de esta pantalla (ver `lib/cartel.ts`).
 * Autor: José David Pérez Miguel
 */
export default function CompartirNegocio() {
  const { negocio, cuenta, avisar } = useStore();
  const { width } = useWindowDimensions();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [modo, setModo] = useState<ModoCartel>('color');

  if (!cuenta) return <Redirect href="/" />;
  if (!negocio) {
    return (
      <Screen contentStyle={{ padding: 20, gap: 12 }}>
        <BackBtn />
        <T size={16} weight={700}>
          Esta pantalla es para cuentas con negocio.
        </T>
      </Screen>
    );
  }

  const enlace = enlaceDeNegocio(negocio.id);
  const ancho = Math.max(220, Math.min(380, width - 40));
  const datos = { id: negocio.id, nombre: negocio.nombre, giro: negocio.giro };

  /** Una sola acción a la vez; si algo falla se avisa con un texto sencillo. */
  async function hacer(clave: string, accion: () => Promise<string | null>) {
    if (ocupado) return;
    setOcupado(clave);
    const r = await accion();
    setOcupado(null);
    if (r) avisar(r);
  }

  return (
    <Screen bottomInset contentStyle={{ gap: 16, paddingHorizontal: 20, paddingBottom: 24 }}>
      <View style={{ paddingTop: 8, marginLeft: -8 }}>
        <BackBtn />
      </View>
      <T size={26} weight={800} ls={-0.02}>
        Comparte tu negocio
      </T>
      <T size={14} lh={1.5} color={C.muted}>
        Tus clientes ven lo que hay hoy en tu negocio con solo tocar tu enlace o leer tu código QR. No tienen que buscarte.
      </T>

      <CartelVista datos={datos} modo={modo} ancho={ancho} />

      <View style={{ gap: 8 }}>
        <T size={14} weight={700}>
          ¿Cómo lo vas a imprimir?
        </T>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {MODOS_CARTEL.map((m) => (
            <Chip key={m.id} label={m.label} active={modo === m.id} tone="green" marca onPress={() => setModo(m.id)} />
          ))}
        </View>
        <T size={12.5} lh={1.4} color={C.muted}>
          {modo === 'bn' ? 'Solo negro, blanco y grises: sirve para cualquier impresora y gasta poca tinta.' : 'Verde y amarillo, como Boti. Se ve mejor en una impresora a color.'}
        </T>
      </View>

      {Platform.OS === 'web' ? (
        <View style={{ gap: 8 }}>
          <Btn label={ocupado === 'imprimir' ? 'Abriendo…' : 'Imprimir o guardar en PDF'} h={52} r={14} size={15} onPress={() => void hacer('imprimir', () => imprimirCartel(datos, modo))} />
          <T size={12.5} lh={1.4} color={C.muted}>
            En la ventana que se abre, elige «Guardar como PDF» si lo quieres en archivo, por ejemplo para mandarlo a una imprenta. Sale solo el cartel, en hoja carta.
          </T>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Btn label={ocupado === 'imprimir' ? 'Abriendo…' : 'Imprimir cartel'} h={52} r={14} size={15} onPress={() => void hacer('imprimir', () => imprimirCartel(datos, modo))} />
          <Btn label={ocupado === 'pdf' ? 'Armando el PDF…' : 'Compartir cartel en PDF'} variant="outline" h={52} r={14} size={15} onPress={() => void hacer('pdf', () => compartirCartelPdf(datos, modo))} />
          <T size={12.5} lh={1.4} color={C.muted}>
            Hoja tamaño carta. Pégala en la puerta o en el mostrador, o mándala en PDF a una imprenta.
          </T>
        </View>
      )}

      <Card style={{ gap: 10, padding: 16 }}>
        <T size={15} weight={700}>
          Comparte tu enlace
        </T>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn label={ocupado === 'compartir' ? 'Abriendo…' : 'Compartir'} h={50} r={14} size={15} flex={1} onPress={() => void hacer('compartir', () => compartirNegocio(datos))} />
          <Btn label="WhatsApp" variant="outline" h={50} r={14} size={15} flex={1} onPress={() => void hacer('whatsapp', () => compartirPorWhatsApp(datos))} />
        </View>
        <Btn label="Copiar enlace" variant="outline" h={50} r={14} size={15} onPress={() => void hacer('copiar', () => copiarEnlace(negocio.id))} />
        <T size={11.5} lh={1.4} color={C.muted} selectable>
          {enlace}
        </T>
      </Card>

      <Card style={{ gap: 6, padding: 16, backgroundColor: C.greenTint, borderColor: C.greenTint }}>
        <T size={14} weight={700} color={C.greenDark}>
          ¿Cómo lo ven tus clientes?
        </T>
        <T size={13} lh={1.5} color={C.greenDark}>
          · Con la cámara del celular: se abre Mercaboot en el navegador, sin instalar nada.{'\n'}· Con la app: en su perfil tocan «Escanear QR de un negocio» y apuntan al código.
        </T>
      </Card>
    </Screen>
  );
}
