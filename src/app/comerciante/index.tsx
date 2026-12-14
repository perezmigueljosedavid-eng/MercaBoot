import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import type { TipoAviso } from '../../data/tipos';
import { consejoDelDia, situacionDe } from '../../lib/asesor';
import { avisoSinPublicados, textoBorradores } from '../../lib/borradores';
import { abiertoSegun, cuandoTexto, proximoCambio } from '../../lib/horario';
import { useAhora } from '../../lib/usarAhora';
import { avisosVigentes, ratingDe, textoRating, useStore, type EstadoRed } from '../../store';
import { useAvisoRapido } from '../../ui/AvisoRapido';
import { haceCuanto, textoPrecio } from '../../ui/bits';
import { Boti } from '../../ui/Boti';
import { FiestaProxima } from '../../ui/Fiestas';
import { Icon } from '../../ui/Icon';
import { Btn, Card, Group, Screen, SectionTitle, Toggle } from '../../ui/kit';
import { Logo } from '../../ui/Logo';
import { NegocioAlDia } from '../../ui/NegocioAlDia';
import { ResumenDelDia } from '../../ui/ResumenDelDia';
import { T } from '../../ui/T';
import { C } from '../../ui/theme';

function Cifra({ valor, etiqueta, color = C.ink }: { valor: string; etiqueta: string; color?: string }) {
  return (
    <Card r={16} style={{ flexBasis: '48%', flexGrow: 1, gap: 4, padding: 16 }}>
      <T size={26} weight={800} color={color}>
        {valor}
      </T>
      <T size={13} color={C.muted}>
        {etiqueta}
      </T>
    </Card>
  );
}

/** Dice si lo que publicas llega al instante a los teléfonos de tus clientes. */
function EstadoEnVivo({ estado }: { estado: EstadoRed }) {
  const [texto, color, fondo] =
    estado === 'en-vivo'
      ? ['En vivo', C.greenDark, C.greenTint]
      : estado === 'sin-internet'
        ? ['Sin internet', C.amberDeep, C.amberTint]
        : ['Conectando', C.greyText, C.grey];
  return (
    <View
      accessibilityLabel={`Conexión: ${texto}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: fondo }}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: estado === 'en-vivo' ? C.green : color }} />
      <T size={12} weight={700} color={color}>
        {texto}
      </T>
    </View>
  );
}

const RAPIDOS: { label: string; tipo: TipoAviso }[] = [
  { label: 'Ya no hay…', tipo: 'agotado' },
  { label: 'Ya hay…', tipo: 'hay' },
  { label: 'Promoción', tipo: 'promo' },
  { label: 'Regalo', tipo: 'regalo' },
  { label: 'Cerrado hoy', tipo: 'cerrado' },
];

export default function HomeComerciante() {
  const { s, negocio, actualizarNegocio, cuenta, numFrecuentes, pedidosPendientes, chatsSinLeer, estadoRed } = useStore();
  // Al marcar «agotado» o «disponible» aparece el botón «Avisar a mis clientes»
  const { cambiar, cartel } = useAvisoRapido();
  const ahora = useAhora(30);
  if (!negocio || !cuenta) return null;

  const propios = s.productos.filter((p) => p.negocioId === negocio.id);
  const borradores = s.borradores.filter((p) => p.negocioId === negocio.id);
  const disponibles = propios.filter((p) => p.disponible).length;
  const agotados = propios.length - disponibles;
  const vacio = propios.length === 0;
  const faltaPerfil = !negocio.direccion && negocio.lat == null && !negocio.mapsUrl;
  const rating = ratingDe(negocio.id, s.resenas);
  const avisosActivos = avisosVigentes(s.avisos.filter((a) => a.negocioId === negocio.id)).length;
  // Un consejo de Boti que cambia cada día (ver «Asesor de tu negocio»)
  const consejoHoy = consejoDelDia(
    situacionDe({ negocio, productos: propios, borradores: borradores.length, avisosVigentes: avisosActivos, resenas: s.resenas.filter((r) => r.negocioId === negocio.id), frecuentes: numFrecuentes }),
    new Date(ahora),
  );
  // Horario automático: lo que dice el horario ahora y cuándo cambia
  const semana = negocio.horarioAuto ? negocio.horarioSemana : undefined;
  const segunHorario = semana ? abiertoSegun(semana, ahora) : null;
  const siguiente = semana ? proximoCambio(semana, ahora) : null;
  const aMano = segunHorario != null && segunHorario !== negocio.abierto;

  return (
    <Screen overlay={cartel} contentStyle={{ gap: 22, paddingTop: 16, paddingHorizontal: 20, paddingBottom: 24 }}>
      {/* cabecera */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Logo uri={negocio.logoUri} nombre={negocio.nombre} size={52} r={16} />
        <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
          <T size={14} color={C.muted}>
            Tu negocio
          </T>
          <T size={22} weight={800} ls={-0.02} numberOfLines={1}>
            {negocio.nombre}
          </T>
        </View>
        <EstadoEnVivo estado={estadoRed} />
      </View>

      {/* estado */}
      <Card style={{ gap: 12, paddingVertical: 16, paddingHorizontal: 18 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T size={16} weight={700}>
              Estado del negocio
            </T>
            <T size={13} color={C.muted}>
              {negocio.abierto ? 'Tus clientes ven que estás abierto' : 'Tus clientes ven que estás cerrado'}
            </T>
          </View>
          <Toggle big value={negocio.abierto} onChange={(v) => actualizarNegocio({ abierto: v })} label="Negocio abierto" />
        </View>
        {semana && siguiente ? (
          <T size={12} lh={1.4} color={aMano ? C.amberText : C.greenDark}>
            {aMano
              ? `Lo cambiaste a mano. Tu horario vuelve a mandar ${cuandoTexto(siguiente.en, ahora)}.`
              : `Horario automático: ${siguiente.abre ? 'abres' : 'cierras'} ${cuandoTexto(siguiente.en, ahora)}.`}
          </T>
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => router.push('/horario')} hitSlop={6}>
          <T size={13} weight={700} color={C.green}>
            {negocio.horarioSemana ? 'Ver o cambiar mi horario ›' : 'Poner mi horario y que se abra solo ›'}
          </T>
        </Pressable>
      </Card>

      {pedidosPendientes > 0 ? (
        <Pressable accessibilityRole="button" onPress={() => router.navigate('/comerciante/pedidos')}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, backgroundColor: C.green, borderColor: C.green }}>
            <View style={{ flex: 1, gap: 2 }}>
              <T size={16} weight={800} color={C.white}>
                🛒 {pedidosPendientes} {pedidosPendientes === 1 ? 'pedido nuevo' : 'pedidos nuevos'} por responder
              </T>
              <T size={13} lh={1.35} color="#CFE6D9">
                Sus productos ya están apartados. Acéptalos o recházalos antes de que se acabe el tiempo.
              </T>
            </View>
            <T size={22} color={C.white}>
              ›
            </T>
          </Card>
        </Pressable>
      ) : null}

      {faltaPerfil ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/editar-negocio')}>
          <Card style={{ gap: 4, padding: 16, backgroundColor: C.amberTint, borderColor: C.amber }}>
            <T size={15} weight={700} color={C.amberDeep}>
              Completa dónde está tu negocio
            </T>
            <T size={13} lh={1.4} color={C.amberDeep}>
              Agrega tu dirección y tu ubicación para que los clientes te encuentren y vean qué tan cerca estás. Toca aquí.
            </T>
          </Card>
        </Pressable>
      ) : null}

      {/* lo que hoy conviene atender y lo que buscaron los vecinos sin encontrar */}
      <ResumenDelDia />

      {/* la racha «Negocio al día»: Boti cuenta los días seguidos con la lista actualizada */}
      <NegocioAlDia />

      {/* cifras */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Cifra valor={String(disponibles)} etiqueta="Productos disponibles" />
        <Cifra valor={String(agotados)} etiqueta="Agotados" color={agotados ? C.red : C.ink} />
        <Pressable accessibilityRole="button" accessibilityLabel="Abrir pedidos" onPress={() => router.navigate('/comerciante/pedidos')} style={{ flexBasis: '48%', flexGrow: 1 }}>
          <Cifra valor={String(pedidosPendientes)} etiqueta={pedidosPendientes === 1 ? 'Pedido nuevo' : 'Pedidos nuevos'} color={pedidosPendientes ? C.red : C.ink} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Abrir chats" onPress={() => router.navigate('/comerciante/chats')} style={{ flexBasis: '48%', flexGrow: 1 }}>
          <Cifra valor={String(chatsSinLeer)} etiqueta={chatsSinLeer === 1 ? 'Chat sin leer' : 'Chats sin leer'} color={chatsSinLeer ? C.red : C.ink} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Abrir avisos" onPress={() => router.navigate('/comerciante/avisos')} style={{ flexBasis: '48%', flexGrow: 1 }}>
          <Cifra valor={String(avisosActivos)} etiqueta={avisosActivos === 1 ? 'Aviso publicado' : 'Avisos publicados'} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Ver mis reseñas" onPress={() => router.push(`/negocio/${negocio.id}`)} style={{ flexBasis: '48%', flexGrow: 1 }}>
          <Cifra valor={rating.promedio != null ? textoRating(rating.promedio) : '—'} etiqueta={rating.total ? `Calificación (${rating.total})` : 'Calificación'} />
        </Pressable>
      </View>

      {/* clientes frecuentes: los elige el comerciante */}
      <Pressable accessibilityRole="button" accessibilityLabel="Abrir clientes frecuentes" onPress={() => router.push('/clientes')}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
          <T size={22}>⭐</T>
          <View style={{ flex: 1, gap: 2 }}>
            <T size={15} weight={700}>
              {numFrecuentes} {numFrecuentes === 1 ? 'cliente frecuente' : 'clientes frecuentes'}
            </T>
            <T size={13} lh={1.35} color={C.muted}>
              Tú decides quién lo es y qué le das: descuento, regalo o cupón.
            </T>
          </View>
          <T size={22} color={C.muted}>
            ›
          </T>
        </Card>
      </Pressable>

      {/* que los clientes te encuentren: enlace, QR y cartel */}
      <Pressable accessibilityRole="button" accessibilityLabel="Compartir mi negocio" onPress={() => router.push('/compartir-negocio')}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
          <Icon name="share" size={22} color={C.green} />
          <View style={{ flex: 1, gap: 2 }}>
            <T size={15} weight={700}>
              Comparte tu negocio
            </T>
            <T size={13} lh={1.35} color={C.muted}>
              Enlace para WhatsApp y un QR para pegar en tu escaparate.
            </T>
          </View>
          <T size={22} color={C.muted}>
            ›
          </T>
        </Card>
      </Pressable>

      {/* un consejo de Boti para hoy y la puerta al asesor */}
      <Pressable accessibilityRole="button" accessibilityLabel="Abrir el asesor de tu negocio" onPress={() => router.push('/asesor-negocio')}>
        <Card style={{ gap: 6, padding: 16, backgroundColor: C.greenTint, borderColor: C.greenTint }}>
          <T size={12} weight={800} color={C.greenDark} ls={0.04}>
            CONSEJO DE BOTI PARA HOY
          </T>
          <T size={15} weight={700} lh={1.3} color={C.greenDark}>
            {consejoHoy.titulo}
          </T>
          <T size={13} lh={1.4} color={C.greenDark} numberOfLines={3}>
            {consejoHoy.texto}
          </T>
          <T size={13} weight={700} color={C.green}>
            Más ideas para tu negocio, y revisar tu fachada con una foto ›
          </T>
        </Card>
      </Pressable>

      {/* fiesta que se acerca */}
      <FiestaProxima giro={negocio.giro} />

      {/* aviso rápido, con Boti y su megáfono */}
      <View style={{ gap: 14, padding: 18, borderRadius: 20, backgroundColor: C.green }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Boti pose="megafono" size={72} claro />
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <T size={18} weight={700} color={C.white}>
              Publicar un aviso rápido
            </T>
            <T size={13} lh={1.35} color={C.white} style={{ opacity: 0.9 }}>
              ¿Se acabó algo o llegó algo nuevo? Tus clientes lo ven al instante.
            </T>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {RAPIDOS.map((x) => (
            <Pressable
              key={x.tipo}
              accessibilityRole="button"
              onPress={() => router.navigate({ pathname: '/comerciante/avisos', params: { tipo: x.tipo, t: String(Date.now()) } })}
              style={{ height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' }}
            >
              <T size={14} weight={600}>
                {x.label}
              </T>
            </Pressable>
          ))}
        </View>
        <Btn label="Escribir aviso" variant="amber" h={46} r={12} size={15} onPress={() => router.navigate('/comerciante/avisos')} />
        <T size={12} lh={1.4} color={C.white} style={{ opacity: 0.85 }}>
          Para fiestas como el Día de las Madres, Día de Muertos o Navidad, toca «Escribir aviso» y elige la fiesta: te damos ideas para tu negocio.
        </T>
      </View>

      {/* productos */}
      <View style={{ gap: 12 }}>
        <SectionTitle title="Mis productos" link={propios.length ? 'Ver todos' : undefined} onLink={() => router.navigate('/comerciante/productos')} />
        {borradores.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Tienes ${textoBorradores(borradores.length)} sin publicar. Ver`}
            onPress={() => router.navigate('/comerciante/productos')}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, backgroundColor: C.amberTint, opacity: pressed ? 0.75 : 1 })}
          >
            <T size={14} weight={700} color={C.amberText} style={{ flex: 1 }}>
              {avisoSinPublicados(propios.length, borradores.length) ?? `Tienes ${textoBorradores(borradores.length)} sin publicar (solo tú los ves)`}
            </T>
            <T size={13} weight={700} color={C.amberText}>
              Ver
            </T>
          </Pressable>
        ) : null}
        {vacio ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, backgroundColor: C.amberTint }}>
            <Boti pose="palma" size={84} />
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <T size={14} weight={700} color={C.amberText}>
                Primer paso: publica lo que vendes
              </T>
              <T size={13} lh={1.4} color={C.amberText}>
                Agrega lo que vendes, con el nombre que tú quieras, y marca si hay o ya se acabó. Con 3 productos tus vecinos ya te encuentran al buscar.
              </T>
            </View>
          </View>
        ) : (
          <Group>
            {[...propios]
              .sort((a, b) => b.actualizado - a.actualizado)
              .slice(0, 4)
              .map((p) => (
                <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T size={15} weight={600}>
                      {p.nombre}
                    </T>
                    <T size={13} color={C.muted}>
                      {textoPrecio(p.precio, p.unidad)} · {haceCuanto(p.actualizado)}
                    </T>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${p.nombre}: ${p.disponible ? 'Disponible' : 'Agotado'}. Tocar para cambiar`}
                    onPress={() => (p.cantidad != null && p.cantidad <= 0 && !p.disponible ? router.push({ pathname: '/producto-form', params: { id: p.id } }) : cambiar(p))}
                    style={{ height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: p.disponible ? C.greenTint : C.redTint, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <T size={12} weight={700} color={p.disponible ? C.greenDark : C.red}>
                      {p.disponible ? 'Disponible' : 'Agotado'}
                    </T>
                  </Pressable>
                </View>
              ))}
          </Group>
        )}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/producto-form')}
          style={{ height: 48, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.dash, alignItems: 'center', justifyContent: 'center' }}
        >
          <T size={15} weight={600}>
            + Agregar producto
          </T>
        </Pressable>
      </View>
    </Screen>
  );
}
