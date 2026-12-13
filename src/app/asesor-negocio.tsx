import React, { useMemo, useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import {
  CUIDADO_DEL_NEGOCIO,
  NOMBRE_AREA,
  TEXTO_COSTO,
  TEXTO_ESFUERZO,
  consejosDeLaApp,
  consejosPorArea,
  situacionDe,
  type Consejo,
  type ResultadoAsesor,
} from '../lib/asesor';
import { pedirConsejosDeFoto, tomarFotoDelNegocio, type EnfoqueDeFoto, type OrigenDeFoto } from '../lib/leerFachada';
import { avisosVigentes, useStore } from '../store';
import { Boti } from '../ui/Boti';
import { BackBtn, Badge, Btn, Card, Chip, Screen } from '../ui/kit';
import { T } from '../ui/T';
import { C } from '../ui/theme';

/**
 * «Asesor de tu negocio»: Boti da ideas sencillas para que el negocio se vea más atractivo, esté bien cuidado y crezca.
 *  1) Foto del frente (o del mostrador): la IA mira la foto y dice qué mejorar. La foto NO se guarda en ningún lado.
 *  2) Lo que le falta al negocio en Mercaboot, con un botón para arreglarlo.
 *  3) Ideas por tema, según el tipo de negocio, y una lista para cuidar y mantener el negocio.
 * Todo lo que no es la foto funciona sin internet y sin la IA (ver `lib/asesor.ts`).
 * Autor: José David Pérez Miguel
 */

function Marcas({ c }: { c: Pick<Consejo, 'esfuerzo' | 'costo'> }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      <Badge bg={C.greenTint} fg={C.greenDark}>
        {TEXTO_ESFUERZO[c.esfuerzo]}
      </Badge>
      <Badge bg={C.grey} fg={C.greyText}>
        {TEXTO_COSTO[c.costo]}
      </Badge>
    </View>
  );
}

function TarjetaConsejo({ c }: { c: Consejo }) {
  return (
    <Card style={{ gap: 8, padding: 16 }}>
      <T size={15} weight={700} lh={1.3}>
        {c.titulo}
      </T>
      <T size={13.5} lh={1.45} color={C.greyText}>
        {c.texto}
      </T>
      <Marcas c={c} />
      {c.ruta && c.rutaTexto ? <Btn label={c.rutaTexto} variant="outline" h={44} r={12} size={14} onPress={() => router.push(c.ruta as never)} /> : null}
    </Card>
  );
}

function Titulo({ children, nota }: { children: string; nota?: string }) {
  return (
    <View style={{ gap: 3, marginTop: 6 }}>
      <T size={18} weight={800} ls={-0.01}>
        {children}
      </T>
      {nota ? (
        <T size={13} lh={1.4} color={C.muted}>
          {nota}
        </T>
      ) : null}
    </View>
  );
}

export default function AsesorNegocio() {
  const { negocio, cuenta, s, numFrecuentes, avisar } = useStore();
  const [enfoque, setEnfoque] = useState<EnfoqueDeFoto>('fachada');
  const [ocupado, setOcupado] = useState(false);
  const [resultado, setResultado] = useState<ResultadoAsesor | null>(null);
  const [miniatura, setMiniatura] = useState<string | null>(null);

  const situacion = useMemo(() => {
    if (!negocio) return null;
    return situacionDe({
      negocio,
      productos: s.productos.filter((p) => p.negocioId === negocio.id),
      borradores: s.borradores.filter((p) => p.negocioId === negocio.id).length,
      avisosVigentes: avisosVigentes(s.avisos.filter((a) => a.negocioId === negocio.id)).length,
      resenas: s.resenas.filter((r) => r.negocioId === negocio.id),
      frecuentes: numFrecuentes,
    });
  }, [negocio, s.productos, s.borradores, s.avisos, s.resenas, numFrecuentes]);

  if (!cuenta) return <Redirect href="/" />;
  if (!negocio || !situacion) {
    return (
      <Screen contentStyle={{ padding: 20, gap: 12 }}>
        <BackBtn />
        <T size={16} weight={700}>
          Esta pantalla es para cuentas con negocio.
        </T>
      </Screen>
    );
  }

  const faltantes = consejosDeLaApp(situacion);
  const porTema = consejosPorArea(situacion.grupo);

  /** Toma o elige la foto y se la manda a Boti. Una sola a la vez. */
  async function revisar(origen: OrigenDeFoto) {
    if (ocupado || !negocio) return;
    setOcupado(true);
    setResultado(null);
    try {
      const foto = await tomarFotoDelNegocio(origen);
      if (!foto) return;
      setMiniatura(foto);
      setResultado(await pedirConsejosDeFoto(foto, enfoque, negocio.giro));
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'No pudimos usar esa foto. Prueba con otra.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Screen bottomInset contentStyle={{ gap: 14, paddingHorizontal: 20, paddingBottom: 28 }}>
      <View style={{ paddingTop: 8, marginLeft: -8 }}>
        <BackBtn />
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Boti pose="pensando" size={84} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <T size={24} weight={800} ls={-0.02} lh={1.15}>
            Asesor de tu negocio
          </T>
          <T size={13.5} lh={1.4} color={C.muted}>
            Ideas sencillas de Boti para que tu negocio se vea mejor y atraiga más clientes.
          </T>
        </View>
      </View>

      {/* 1) la foto */}
      <Card style={{ gap: 12, padding: 16 }}>
        <T size={16} weight={800}>
          Enséñale tu negocio a Boti
        </T>
        <T size={13.5} lh={1.45} color={C.greyText}>
          Toma una foto y Boti te dice qué se ve bien y qué podrías mejorar. La foto solo se usa para esto: no se guarda ni la ve nadie más.
        </T>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Chip label="El frente de mi negocio" active={enfoque === 'fachada'} tone="green" marca onPress={() => setEnfoque('fachada')} />
          <Chip label="Mi mostrador por dentro" active={enfoque === 'interior'} tone="green" marca onPress={() => setEnfoque('interior')} />
        </View>
        <T size={12.5} lh={1.4} color={C.muted}>
          {enfoque === 'fachada' ? 'Párate enfrente y toma el local completo, con buena luz y sin gente tapando.' : 'Toma el mostrador o la vitrina de frente, completa, con buena luz.'}
        </T>
        {Platform.OS === 'web' ? (
          <Btn label={ocupado ? 'Boti está mirando…' : 'Elegir una foto'} h={50} r={14} size={15} disabled={ocupado} onPress={() => void revisar('galeria')} />
        ) : (
          <View style={{ gap: 8 }}>
            <Btn label={ocupado ? 'Boti está mirando…' : 'Tomar una foto'} h={50} r={14} size={15} disabled={ocupado} onPress={() => void revisar('camara')} />
            <Btn label="Elegir de mi galería" variant="outline" h={48} r={14} size={15} disabled={ocupado} onPress={() => void revisar('galeria')} />
          </View>
        )}
        {ocupado ? (
          <T size={12.5} lh={1.4} color={C.muted}>
            Puede tardar hasta un minuto. No cierres esta pantalla.
          </T>
        ) : null}

        {miniatura && resultado ? (
          <Image source={{ uri: `data:image/jpeg;base64,${miniatura}` }} accessibilityLabel="La foto que mandaste" style={{ width: '100%', height: 150, borderRadius: 12, backgroundColor: C.grey }} resizeMode="cover" />
        ) : null}

        {resultado && !resultado.ok ? (
          <View style={{ padding: 12, borderRadius: 12, backgroundColor: C.amberTint, gap: 4 }}>
            <T size={13.5} lh={1.45} color={C.amberDeep}>
              {resultado.mensaje}
            </T>
          </View>
        ) : null}

        {resultado && resultado.ok ? (
          <View style={{ gap: 12 }}>
            {resultado.resumen ? (
              <T size={14} lh={1.5}>
                {resultado.resumen}
              </T>
            ) : null}
            {resultado.nota ? (
              <T size={12.5} lh={1.4} color={C.muted}>
                {resultado.nota}
              </T>
            ) : null}
            {resultado.loBueno.length > 0 ? (
              <View style={{ padding: 12, borderRadius: 12, backgroundColor: C.greenTint, gap: 6 }}>
                <T size={13.5} weight={700} color={C.greenDark}>
                  Lo que ya está bien
                </T>
                {resultado.loBueno.map((t) => (
                  <T key={t} size={13.5} lh={1.4} color={C.greenDark}>
                    ✓ {t}
                  </T>
                ))}
              </View>
            ) : null}
            {resultado.primerPaso ? (
              <View style={{ padding: 12, borderRadius: 12, backgroundColor: C.amberTint, gap: 4 }}>
                <T size={13.5} weight={700} color={C.amberDeep}>
                  Para empezar hoy
                </T>
                <T size={13.5} lh={1.45} color={C.amberDeep}>
                  {resultado.primerPaso}
                </T>
              </View>
            ) : null}
            <View style={{ gap: 10 }}>
              {resultado.mejoras.map((m, i) => (
                <View key={`${i}-${m.titulo}`} style={{ gap: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line }}>
                  <T size={15} weight={700} lh={1.3}>
                    {i + 1}. {m.titulo}
                  </T>
                  <T size={13.5} lh={1.45} color={C.greyText}>
                    {m.queHacer}
                  </T>
                  <Marcas c={m} />
                </View>
              ))}
            </View>
            <T size={12} lh={1.4} color={C.muted}>
              Son ideas para probar, no reglas. Tú conoces tu negocio mejor que nadie: quédate con lo que te sirva.
            </T>
          </View>
        ) : null}
      </Card>

      {/* 2) lo que le falta en la app */}
      {faltantes.length > 0 ? (
        <View style={{ gap: 10 }}>
          <Titulo nota="Cosas pequeñas de tu negocio en Mercaboot que ayudan a que más gente te encuentre y te pida.">Para tu negocio en Mercaboot</Titulo>
          {faltantes.slice(0, 5).map((c) => (
            <TarjetaConsejo key={c.id} c={c} />
          ))}
          {faltantes.length > 5 ? (
            <T size={12.5} lh={1.4} color={C.muted}>
              Cuando termines con estas, te muestro {faltantes.length - 5 === 1 ? 'una idea más' : `${faltantes.length - 5} ideas más`}.
            </T>
          ) : null}
        </View>
      ) : (
        <Card style={{ padding: 16, gap: 4, backgroundColor: C.greenTint, borderColor: C.greenTint }}>
          <T size={15} weight={700} color={C.greenDark}>
            Tu negocio en Mercaboot está bien completo
          </T>
          <T size={13.5} lh={1.45} color={C.greenDark}>
            Ya tienes lo básico. Sigue con las ideas de abajo para que se vea todavía mejor y crezca.
          </T>
        </Card>
      )}

      {/* 3) ideas por tema, según el tipo de negocio */}
      {porTema.map((g) => (
        <View key={g.area} style={{ gap: 10 }}>
          <Titulo>{NOMBRE_AREA[g.area]}</Titulo>
          {g.consejos.map((c) => (
            <TarjetaConsejo key={c.id} c={c} />
          ))}
        </View>
      ))}

      {/* 4) limpieza y mantenimiento */}
      <View style={{ gap: 10 }}>
        <Titulo nota="Un negocio cuidado se nota y se recomienda. Estas costumbres ayudan a que siempre se vea bien.">Cuidar y mantener tu negocio</Titulo>
        {CUIDADO_DEL_NEGOCIO.map((g) => (
          <Card key={g.cuando} style={{ gap: 8, padding: 16 }}>
            <T size={15} weight={700}>
              {g.titulo}
            </T>
            {g.tareas.map((t) => (
              <View key={t} style={{ flexDirection: 'row', gap: 8 }}>
                <T size={13.5} color={C.green} weight={700}>
                  ✓
                </T>
                <T size={13.5} lh={1.45} color={C.greyText} style={{ flex: 1 }}>
                  {t}
                </T>
              </View>
            ))}
          </Card>
        ))}
      </View>

      <T size={12} lh={1.45} color={C.muted}>
        Boti da ideas generales y no promete ventas. Para temas de impuestos, permisos o salud, pregunta en tu municipio o con una persona que sepa del tema.
      </T>
    </Screen>
  );
}
