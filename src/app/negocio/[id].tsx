import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { nombreCategoria, textoEtiquetas } from '../../data/contenido';
import type { CategoriaProducto } from '../../data/tipos';
import { perfilDeProducto } from '../../ia/ingredientes';
import { compartirNegocio } from '../../lib/compartir';
import { olvidarDestino } from '../../lib/enlaces';
import { abrirMapas, abrirTelefono, distanciaA, etiquetaDistancia } from '../../lib/geo';
import { useBoti } from '../../lib/boti';
import { useUbicacion } from '../../lib/ubicacion';
import { cuandoTexto, proximoCambio } from '../../lib/horario';
import { diaDeHoy } from '../../lib/rachaNegocio';
import { DESDE_CUANTOS, filtrarProductos, POR_PAGINA } from '../../lib/listaProductos';
import { cantidadTexto, dinero, disponibleParaPedir, minutosEnPalabras, pasoCantidad, sePuedePedir } from '../../lib/pedidos';
import { avisosVigentes, OTRO_NEGOCIO, ratingDe, textoRating, useStore } from '../../store';
import { AvisoFila, haceCuanto, textoPrecio } from '../../ui/bits';
import { BuscadorProductos, VerMas } from '../../ui/BuscadorProductos';
import { Confirmar } from '../../ui/Dialogo';
import { FotoProducto } from '../../ui/FotoProducto';
import { Icon, IconName } from '../../ui/Icon';
import { Badge, BackBtn, Btn, Card, Group, OpenDot, Screen, Tag } from '../../ui/kit';
import { Logo } from '../../ui/Logo';
import { Stepper } from '../../ui/pedidos';
import { selloDelNegocio, SelloGrande } from '../../ui/SelloAlDia';
import { ReportarHoja, type ObjetoReportado } from '../../ui/Reportar';
import { T } from '../../ui/T';
import { C } from '../../ui/theme';

type Pestana = 'productos' | 'avisos' | 'resenas';

function Dato({ icono, texto }: { icono: IconName; texto: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
      <View style={{ marginTop: 1 }}>
        <Icon name={icono} size={16} color={C.muted} />
      </View>
      <T size={14} lh={1.35} color={C.greyText} style={{ flex: 1 }}>
        {texto}
      </T>
    </View>
  );
}

export default function Negocio() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s, cuenta, favoritos, toggleFavorito, cambiarModo, carrito, agregarAlCarrito, ponerCantidad, avisar } = useStore();
  const { decir } = useBoti();
  const insets = useSafeAreaInsets();
  const { coords } = useUbicacion();
  const [cambio, setCambio] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState('');
  const [pestana, setPestana] = useState<Pestana>('productos');
  // Producto abierto en la hoja de detalle (foto, descripción y características).
  const [detalleId, setDetalleId] = useState<string | null>(null);
  // Tiendas con muchos productos: buscador, categoría y «Ver más»
  const [busqueda, setBusqueda] = useState('');
  const [categoria, setCategoria] = useState<CategoriaProducto | null>(null);
  const [limite, setLimite] = useState(POR_PAGINA);
  // Lo que se está reportando (una reseña o este negocio)
  const [reportando, setReportando] = useState<ObjetoReportado | null>(null);

  // Quien llegó por un enlace o QR sin tener sesión ya fue llevado hasta aquí: se deja de recordar el destino (con una pausa, porque
  // al entrar se hacen varias redirecciones seguidas que todavía lo consultan).
  useEffect(() => {
    const t = setTimeout(olvidarDestino, 4000);
    return () => clearTimeout(t);
  }, []);

  // El aviso se quita solo.
  useEffect(() => {
    if (!mensaje) return;
    const t = setTimeout(() => setMensaje(''), 4500);
    return () => clearTimeout(t);
  }, [mensaje]);

  const n = s.negocios.find((x) => x.id === id);
  const productos = useMemo(() => s.productos.filter((p) => p.negocioId === id), [s.productos, id]);
  const filtrados = useMemo(() => filtrarProductos(productos, busqueda, categoria), [productos, busqueda, categoria]);
  const avisos = useMemo(() => avisosVigentes(s.avisos.filter((a) => a.negocioId === id)), [s.avisos, id]);
  const resenas = useMemo(() => s.resenas.filter((x) => x.negocioId === id), [s.resenas, id]);

  if (!n) {
    return (
      <Screen contentStyle={{ padding: 20, gap: 12 }}>
        <BackBtn />
        <T size={16} weight={700}>
          Este negocio ya no está disponible.
        </T>
      </Screen>
    );
  }

  const reclamado = !!n.duenoId;
  const esMio = !!cuenta && n.duenoId === cuenta.id;
  // Marcar favorito es cosa de cliente, y nadie lo hace con su propio negocio.
  const esCliente = cuenta?.rol === 'cliente' && !esMio;
  const favorito = favoritos.includes(n.id);
  const rating = ratingDe(n.id, s.resenas);
  const miResena = cuenta ? resenas.find((x) => x.autorId === cuenta.id) : undefined;
  const miTrato = cuenta ? s.frecuentes.find((f) => f.negocioId === n.id && f.clienteId === cuenta.id) : undefined;
  // Se puede apartar si es un negocio con dueño que recibe pedidos y quien mira es un cliente (no el dueño).
  const recibePedidos = reclamado && n.aceptaPedidos;
  const puedePedir = esCliente && recibePedidos;
  const enCarrito = (productoId: string) => (carrito?.negocio.id === n.id ? (carrito.lineas.find((l) => l.producto.id === productoId)?.cantidad ?? 0) : 0);
  const agregar = (productoId: string) => {
    const r = agregarAlCarrito(productoId);
    if (r === OTRO_NEGOCIO) setCambio(productoId);
    else if (r) setMensaje(r);
    else decir('¡Anotado! Ya está en tu carrito.', { pose: 'caja', emocion: 'brinco', ms: 3500 });
  };
  // Primero lo que hay y luego lo agotado; se dibujan de a POR_PAGINA para que una tienda grande no haga lenta la pantalla
  const ordenados = [...filtrados.filter((p) => p.disponible), ...filtrados.filter((p) => !p.disponible)];
  const visibles = ordenados.slice(0, limite);
  const disponibles = visibles.filter((p) => p.disponible);
  const agotados = visibles.filter((p) => !p.disponible);
  const restantes = ordenados.length - visibles.length;
  const filtrando = !!busqueda.trim() || categoria !== null;
  const ultima = productos.reduce((m, p) => Math.max(m, p.actualizado), 0);
  const dist = etiquetaDistancia(distanciaA(n, coords));

  const fila = (p: (typeof productos)[number]) => {
    const libre = p.cantidad == null ? null : Math.max(0, p.cantidad - p.apartado);
    const todoApartado = p.disponible && libre === 0;
    const cant = enCarrito(p.id);
    const tope = disponibleParaPedir(p);
    return (
      <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ver detalles de ${p.nombre}`}
          onPress={() => setDetalleId(p.id)}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
        >
          <FotoProducto producto={p} size={52} r={12} />
          <View style={{ flex: 1, gap: 3 }}>
            <T size={15} weight={600} color={p.disponible ? C.ink : C.muted}>
              {p.nombre}
            </T>
            <T size={13} color={C.muted}>
              {textoPrecio(p.precio, p.unidad)}
              {p.porEncargo ? ' · por encargo' : ''}
            </T>
            <T size={12} color={C.muted}>
              {[nombreCategoria(p.categoria), textoEtiquetas(perfilDeProducto(p, n.giro).etiquetas, 3)].filter(Boolean).join(' · ')}
              {p.disponible && libre != null && libre > 0 ? ` · Quedan ${cantidadTexto(libre)}` : ''}
              {todoApartado ? ' · Todo apartado por ahora' : ''}
            </T>
          </View>
        </Pressable>
        <View style={{ alignItems: 'flex-end', gap: 8 }}>
          <Badge bg={todoApartado ? C.amberTint : p.disponible ? C.greenTint : C.redTint} fg={todoApartado ? C.amberText : p.disponible ? C.greenDark : C.red}>
            {todoApartado ? 'Apartado' : p.disponible ? (p.porEncargo ? 'Por encargo' : 'Hay') : p.porEncargo ? 'Sin pedidos' : 'Agotado'}
          </Badge>
          {puedePedir && sePuedePedir(p) ? (
            cant > 0 ? (
              <Stepper
                chico
                cantidad={cant}
                etiqueta={p.nombre}
                masDeshabilitado={cant >= tope}
                onMenos={() => {
                  const r = ponerCantidad(p.id, cant - pasoCantidad(p.unidad, p.medios));
                  if (r) setMensaje(r);
                }}
                onMas={() => agregar(p.id)}
              />
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Agregar ${p.nombre} al carrito`}
                onPress={() => agregar(p.id)}
                style={{ height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.green, flexDirection: 'row', alignItems: 'center', gap: 6 }}
              >
                <Icon name="plus" size={15} color={C.white} />
                <T size={13} weight={700} color={C.white}>
                  Agregar
                </T>
              </Pressable>
            )
          ) : null}
        </View>
      </View>
    );
  };

  const barra = carrito && esCliente;

  return (
    <View style={{ flex: 1 }}>
    <Screen bottomInset contentStyle={{ paddingTop: 0, paddingBottom: barra ? 100 : 24 }}>
      {/* portada */}
      <View style={{ height: 120 + insets.top, paddingTop: insets.top + 8, paddingHorizontal: 12, backgroundColor: C.greenTint, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.white }}>
          <BackBtn />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={esMio ? 'Compartir mi negocio: enlace y QR' : 'Compartir este negocio'}
          onPress={() => {
            // Al dueño se le lleva a su pantalla completa (QR y cartel); a los demás se les abre «Compartir» del teléfono
            if (esMio) return router.push('/compartir-negocio');
            void compartirNegocio({ id: n.id, nombre: n.nombre }).then((r) => {
              if (r) avisar(r);
            });
          }}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="share" size={20} color={C.ink} />
        </Pressable>
      </View>

      <View style={{ gap: 14, paddingHorizontal: 20 }}>
        <View style={{ marginTop: -44, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <View style={{ borderWidth: 4, borderColor: C.bg, borderRadius: 26, backgroundColor: C.bg }}>
            <Logo uri={n.logoUri} nombre={n.nombre} size={84} r={22} />
          </View>
          {reclamado ? <OpenDot abierto={n.abierto} size={13} /> : null}
        </View>

        <View style={{ gap: 4 }}>
          <T size={24} weight={800} ls={-0.02}>
            {n.nombre}
          </T>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <T size={14} color={C.muted}>
              {n.giro}
            </T>
            {rating.promedio != null ? (
              <T size={14} weight={700}>
                {textoRating(rating.promedio)} <T size={14} color={C.muted}>({rating.total})</T>
              </T>
            ) : null}
            {n.aDomicilio ? (
              <Tag bg={C.greenTint} fg={C.greenDark}>
                A domicilio
              </Tag>
            ) : null}
          </View>
        </View>

        {n.descripcion ? (
          <T size={14} lh={1.45} color={C.greyText}>
            {n.descripcion}
          </T>
        ) : null}

        {(() => {
          const sello = reclamado ? selloDelNegocio(n.racha, diaDeHoy()) : null;
          return sello ? <SelloGrande sello={sello} /> : null;
        })()}

        <View style={{ gap: 8 }}>
          <Dato icono="pin" texto={[n.direccion, dist].filter(Boolean).join(' · ') || 'Dirección sin registrar. Usa «Cómo llegar» para ver el mapa.'} />
          {n.horario ? <Dato icono="clock" texto={n.horario} /> : null}
          {reclamado && !n.abierto && n.horarioAuto && n.horarioSemana
            ? (() => {
                const c = proximoCambio(n.horarioSemana);
                return c?.abre ? <Dato icono="clock" texto={`Abre ${cuandoTexto(c.en)}`} /> : null;
              })()
            : null}
          {n.telefono ? <Dato icono="phone" texto={n.telefono} /> : null}
          {n.aDomicilio && n.zonaEntrega ? <Dato icono="navigation" texto={`Entrega a domicilio: ${n.zonaEntrega}`} /> : null}
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn label="Cómo llegar" h={46} r={12} size={14} flex={1} onPress={() => abrirMapas(n)} />
          {n.telefono ? (
            <Btn label="Llamar" variant="outline" h={46} r={12} size={14} flex={1} onPress={() => abrirTelefono(n.telefono as string)} />
          ) : null}
          {reclamado && esCliente ? (
            <Btn label="Chatear" variant="outline" h={46} r={12} size={14} flex={1} onPress={() => router.push(`/chat-negocio/${n.id}`)} />
          ) : null}
        </View>

        {esCliente ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: favorito }}
            onPress={() => toggleFavorito(n.id)}
            style={{
              height: 46,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: favorito ? C.amber : C.input,
              backgroundColor: favorito ? C.amberTint : C.white,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T size={14} weight={600} color={favorito ? C.amberText : C.ink}>
              {favorito ? '♥ En tus favoritos' : '♡ Guardar en favoritos'}
            </T>
          </Pressable>
        ) : null}

        {miTrato ? (
          <Card style={{ gap: 4, padding: 14, backgroundColor: C.amberTint, borderColor: C.amber }}>
            <T size={15} weight={700} color={C.amberDeep}>
              ⭐ Eres cliente frecuente de este negocio
            </T>
            <T size={13} lh={1.4} color={C.amberDeep}>
              {[miTrato.descuentoPct > 0 ? `${miTrato.descuentoPct}% de descuento en tus pedidos` : '', miTrato.beneficio ?? ''].filter(Boolean).join(' · ')}
            </T>
          </Card>
        ) : null}

        {esCliente && reclamado ? (
          <Card style={{ gap: 4, padding: 14, backgroundColor: recibePedidos ? C.greenTint : C.grey, borderColor: recibePedidos ? C.green : C.line }}>
            <T size={14} weight={700} color={recibePedidos ? C.greenDark : C.greyText}>
              {recibePedidos ? '🛒 Aparta tu pedido desde aquí' : 'Por ahora no recibe pedidos en la app'}
            </T>
            <T size={13} lh={1.4} color={recibePedidos ? C.greenDark : C.greyText}>
              {recibePedidos
                ? `Agrega productos y aparta. Se te guarda ${minutosEnPalabras(n.apartadoMin)} mientras el negocio lo acepta y lo prepara. Pagas ${n.aceptaTransferencia ? (n.aceptaTarjeta ? 'en persona, por transferencia o con tarjeta' : 'en persona o por transferencia') : 'en persona'}${n.aDomicilio ? ' y puedes pedirlo a domicilio' : ''}.${n.abierto ? '' : ' Ahora está cerrado: espera a que abra.'}`
                : 'Puedes escribirle por el chat para preguntar o ponerte de acuerdo.'}
            </T>
          </Card>
        ) : null}

        {esMio ? (
          <Card style={{ gap: 10, padding: 16, backgroundColor: C.greenTint, borderColor: C.green }}>
            <T size={15} weight={700} color={C.greenDark}>
              Así ven tu negocio los clientes
            </T>
            <T size={13} lh={1.45} color={C.greenDark}>
              Para cambiar tus productos, avisos o datos, pasa a tu modo comerciante.
            </T>
            <Btn
              label="Ir a mi negocio"
              h={44}
              r={12}
              size={14}
              onPress={() => {
                if (!cambiarModo('comerciante')) router.replace('/comerciante');
              }}
            />
          </Card>
        ) : null}

        {!reclamado ? (
          <Card style={{ gap: 10, padding: 16, backgroundColor: C.amberTint, borderColor: C.amber }}>
            <T size={15} weight={700} color={C.amberDeep}>
              Este negocio aún no publica en Mercaboot
            </T>
            <T size={13} lh={1.45} color={C.amberDeep}>
              Está en el directorio de la comunidad para que lo encuentres, pero todavía no comparte qué productos tiene. ¿Eres el dueño? Para proteger a cada negocio, solo se reclama con el código que el equipo de Mercaboot entrega a su dueño. {cuenta ? 'Si lo tienes, reclámalo con tu misma cuenta.' : 'Si lo tienes, crea tu cuenta y reclámalo.'} Si no eres el dueño, no hace falta que toques nada.
            </T>
            {!cuenta?.negocioId ? (
              <Btn
                label="Soy el dueño, tengo mi código"
                variant="amber"
                h={44}
                r={12}
                size={14}
                onPress={() =>
                  cuenta
                    ? router.push({ pathname: '/abrir-negocio', params: { reclamar: n.id } })
                    : router.push({ pathname: '/registro', params: { rol: 'comerciante', reclamar: n.id } })
                }
              />
            ) : null}
          </Card>
        ) : null}

        {/* pestañas */}
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 24, borderBottomWidth: 1, borderBottomColor: C.line }}>
          {(
            [
              ['productos', 'Productos'],
              ['avisos', `Avisos${avisos.length ? ` (${avisos.length})` : ''}`],
              ['resenas', `Reseñas${rating.total ? ` (${rating.total})` : ''}`],
            ] as [Pestana, string][]
          ).map(([k, label]) => {
            const on = pestana === k;
            return (
              <Pressable
                key={k}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setPestana(k)}
                style={{ paddingVertical: 10, borderBottomWidth: 2.5, borderBottomColor: on ? C.green : 'transparent' }}
              >
                <T size={14} weight={on ? 700 : 600} color={on ? C.ink : C.muted}>
                  {label}
                </T>
              </Pressable>
            );
          })}
        </View>

        {pestana === 'productos' ? (
  productos.length === 0 ? (
            <T size={14} lh={1.45} color={C.muted}>
              {reclamado ? 'Este negocio todavía no ha publicado sus productos.' : 'Cuando el dueño se una a Mercaboot, aquí verás qué tiene disponible cada día.'}
            </T>
          ) : (
            <View style={{ gap: 12 }}>
              {ultima ? (
                <T size={12} color={C.muted}>
                  Productos actualizados {haceCuanto(ultima)}
                </T>
              ) : null}
              {productos.length > DESDE_CUANTOS ? (
                <BuscadorProductos
                  productos={productos}
                  busqueda={busqueda}
                  onBusqueda={(t) => {
                    setBusqueda(t);
                    setLimite(POR_PAGINA);
                  }}
                  categoria={categoria}
                  onCategoria={(c) => {
                    setCategoria(c);
                    setLimite(POR_PAGINA);
                  }}
                  placeholder={`Buscar en ${n.nombre}`}
                />
              ) : null}
              {filtrando && ordenados.length === 0 ? (
                <T size={14} lh={1.45} color={C.muted}>
                  No encontramos productos con eso. Prueba con otra palabra o pregúntale al negocio por el chat.
                </T>
              ) : null}
              {disponibles.length ? <Group>{disponibles.map(fila)}</Group> : null}
              {agotados.length ? (
                <>
                  <T size={13} weight={700} color={C.muted}>
                    Agotados por ahora
                  </T>
                  <Group>{agotados.map(fila)}</Group>
                </>
              ) : null}
              {restantes > 0 ? <VerMas restantes={restantes} onPress={() => setLimite((l) => l + POR_PAGINA)} /> : null}
            </View>
          )
        ) : null}

        {pestana === 'avisos' ? (
          avisos.length ? (
            <Group>
              {avisos.map((a) => (
                <AvisoFila key={a.id} a={a} mostrarNegocio={false} />
              ))}
            </Group>
          ) : (
            <T size={14} color={C.muted}>
              Este negocio no tiene avisos por ahora.
            </T>
          )
        ) : null}

        {pestana === 'resenas' ? (
          <View style={{ gap: 12 }}>
            {esCliente && reclamado ? (
              <Btn
                label={miResena ? 'Editar mi reseña' : 'Dejar reseña'}
                h={46}
                r={12}
                size={14}
                onPress={() => router.push(`/resena/${n.id}`)}
              />
            ) : null}
            {resenas.length === 0 ? (
              <T size={14} color={C.muted}>
                Aún no hay reseñas.{esCliente && reclamado ? ' Sé la primera persona en opinar.' : ''}
              </T>
            ) : (
              resenas.map((x) => (
                <Card key={x.id} style={{ gap: 8, padding: 14 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <T size={14} weight={700}>
                      {x.autor}
                      {cuenta && x.autorId === cuenta.id ? ' (tú)' : ''}
                    </T>
                    <T size={14} weight={700} color={C.amber}>
                      {'★'.repeat(x.estrellas)}
                      <T size={14} weight={700} color={C.off}>
                        {'★'.repeat(5 - x.estrellas)}
                      </T>
                    </T>
                  </View>
                  {x.etiquetas.length ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {x.etiquetas.map((e) => (
                        <Tag key={e} bg={C.greenTint} fg={C.greenDark}>
                          {e}
                        </Tag>
                      ))}
                    </View>
                  ) : null}
                  {x.comentario ? (
                    <T size={14} lh={1.45}>
                      {x.comentario}
                    </T>
                  ) : null}
                  {cuenta && x.autorId !== cuenta.id ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Reportar la reseña de ${x.autor}`}
                      onPress={() => setReportando({ tipo: 'resena', id: x.id, queSe: 'esta reseña' })}
                      hitSlop={8}
                      style={{ alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 4 }}
                    >
                      <Icon name="flag" size={13} color={C.muted} />
                      <T size={12} weight={600} color={C.muted}>
                        Reportar
                      </T>
                    </Pressable>
                  ) : null}
                </Card>
              ))
            )}
          </View>
        ) : null}

        {cuenta && !esMio ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reportar este negocio"
            onPress={() => setReportando({ tipo: 'negocio', id: n.id, queSe: 'este negocio' })}
            hitSlop={8}
            style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10 }}
          >
            <Icon name="flag" size={14} color={C.muted} />
            <T size={13} weight={600} color={C.muted}>
              Reportar este negocio
            </T>
          </Pressable>
        ) : null}
      </View>
    </Screen>

    {barra ? (
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 12, gap: 8 }}>
        {mensaje ? (
          <View accessibilityRole="alert" style={{ borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: C.ink }}>
            <T size={13} weight={600} lh={1.4} color={C.white}>
              {mensaje}
            </T>
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ver mi carrito"
          onPress={() => router.push('/carrito')}
          style={{ height: 56, borderRadius: 16, backgroundColor: C.green, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 10 }}
        >
          <Icon name="cart" size={22} color={C.white} />
          <View style={{ flex: 1 }}>
            <T size={15} weight={700} color={C.white} numberOfLines={1}>
              Ver carrito · {carrito.cuantos} {carrito.cuantos === 1 ? 'producto' : 'productos'}
            </T>
            {carrito.negocio.id !== n.id ? (
              <T size={11} color="#CFE6D9" numberOfLines={1}>
                de {carrito.negocio.nombre}
              </T>
            ) : null}
          </View>
          <T size={16} weight={800} color={C.white}>
            {dinero(carrito.subtotal)}
          </T>
        </Pressable>
      </View>
    ) : mensaje ? (
      <View pointerEvents="none" style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 16 }}>
        <View accessibilityRole="alert" style={{ borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: C.ink }}>
          <T size={13} weight={600} lh={1.4} color={C.white}>
            {mensaje}
          </T>
        </View>
      </View>
    ) : null}

    {/* Hoja de detalle del producto: foto, precio, descripción y características (como en las tiendas en línea). */}
    {(() => {
      const p = detalleId ? productos.find((x) => x.id === detalleId) : null;
      if (!p) return null;
      const cant = enCarrito(p.id);
      return (
        <Modal transparent animationType="slide" visible onRequestClose={() => setDetalleId(null)}>
          <Pressable accessibilityLabel="Cerrar" onPress={() => setDetalleId(null)} style={{ flex: 1, backgroundColor: 'rgba(15, 26, 20, 0.45)' }} />
          <View style={{ backgroundColor: C.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '82%', paddingBottom: insets.bottom + 16 }}>
            <View style={{ alignItems: 'center', paddingTop: 10 }}>
              <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: C.input }} />
            </View>
            <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
              <FotoProducto producto={p} ancho />
              <View style={{ gap: 6 }}>
                <T size={21} weight={800} lh={1.25}>
                  {p.nombre}
                </T>
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <T size={19} weight={800} color={C.greenDark}>
                    {textoPrecio(p.precio, p.unidad)}
                  </T>
                  <Badge bg={p.disponible ? C.greenTint : C.redTint} fg={p.disponible ? C.greenDark : C.red}>
                    {p.disponible ? (p.porEncargo ? 'Por encargo' : 'Hay ahora') : p.porEncargo ? 'Sin pedidos por ahora' : 'Agotado'}
                  </Badge>
                </View>
                {pasoCantidad(p.unidad, p.medios) === 0.5 ? (
                  <T size={12.5} color={C.muted}>
                    Puedes pedir en medios: ½, 1 ½, 2 ½… {p.unidad}
                  </T>
                ) : null}
              </View>
              {p.descripcion ? (
                <View style={{ gap: 6, padding: 14, borderRadius: 16, backgroundColor: C.bg }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Icon name="info" size={15} color={C.ink} />
                    <T size={14} weight={700}>
                      Información
                    </T>
                  </View>
                  <T size={14} lh={1.5} color={C.greyText}>
                    {p.descripcion}
                  </T>
                </View>
              ) : null}
              {p.caracteristicas && p.caracteristicas.length > 0 ? (
                <View style={{ gap: 8 }}>
                  <T size={14} weight={700}>
                    Características importantes
                  </T>
                  <View style={{ gap: 6 }}>
                    {p.caracteristicas.map((c) => (
                      <View key={c} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.green, marginTop: 6 }} />
                        <T size={14} lh={1.45} color={C.greyText} style={{ flex: 1 }}>
                          {c}
                        </T>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}
              <T size={12} color={C.muted}>
                {nombreCategoria(p.categoria)} · Vendido por {n.nombre}
              </T>
              {puedePedir && sePuedePedir(p) ? (
                <Btn
                  label={cant > 0 ? `Agregar otro (llevas ${cantidadTexto(cant)})` : 'Agregar al carrito'}
                  onPress={() => {
                    agregar(p.id);
                    setDetalleId(null);
                  }}
                />
              ) : null}
            </ScrollView>
          </View>
        </Modal>
      );
    })()}

    <ReportarHoja objeto={reportando} onCerrar={() => setReportando(null)} />

    <Confirmar
      visible={cambio != null}
      titulo="¿Empezar un carrito nuevo?"
      texto={`Tu carrito tiene productos de «${carrito?.negocio.nombre ?? 'otro negocio'}». Un pedido es de un solo negocio. ¿Quieres vaciarlo y agregar este producto de «${n.nombre}»?`}
      confirmar="Sí, cambiar"
      onCancelar={() => setCambio(null)}
      onConfirmar={() => {
        const id = cambio;
        setCambio(null);
        if (id) {
          const r = agregarAlCarrito(id, undefined, true);
          if (r) setMensaje(r);
        }
      }}
    />
    </View>
  );
}
