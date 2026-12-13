import React, { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import type { LineaPedido, Pedido, Producto } from '../data/tipos';
import {
  cambiosParaEnviar,
  cantidadConUnidad,
  decisionDePropuesta,
  dinero,
  disponibleParaPedir,
  lineaResultante,
  MAX_REVISIONES,
  MINUTOS_PARA_DECIDIR,
  pasoCantidad,
  redondear,
  resultadoDeRevision,
  sePuedePedir,
  textoCambio,
  textoPropuesta,
  textoSiFalta,
  totalesDeRevision,
  type CambioParaEnviar,
  type DecisionLinea,
} from '../lib/pedidos';
import type { DecisionCambios } from '../store';
import { Confirmar } from './Dialogo';
import { Btn, Card, Chip, Group, Toggle } from './kit';
import { Stepper } from './pedidos';
import { T } from './T';
import { C, FONT } from './theme';

/**
 * Cuando falta algo de un pedido (como hacen las tiendas grandes: se revisa producto por producto y el cliente decide):
 *  · `RevisionNegocio`: el comerciante marca qué hay, qué no y qué cambia por otro producto.
 *  · `CambiosDelCliente`: el cliente ve los cambios y decide.
 *  · `HistorialCambios`: lo que ya se cambió en un pedido.
 * Los números y las reglas de verdad las pone la base de datos; aquí solo se calcula lo que se muestra.
 * Autor: José David Pérez Miguel
 */

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/* ───────────────────────── el comerciante revisa producto por producto ───────────────────────── */

export function RevisionNegocio({
  pedido,
  lineas,
  productos,
  ocupado,
  error,
  onEnviar,
  onCerrar,
}: {
  pedido: Pedido;
  lineas: LineaPedido[];
  /** El catálogo del negocio (para elegir con qué se cambia algo). */
  productos: Producto[];
  ocupado: boolean;
  error?: string;
  onEnviar: (cambios: CambioParaEnviar[], marcarAgotado: boolean) => void;
  onCerrar: () => void;
}) {
  const [decisiones, setDecisiones] = useState<Record<string, DecisionLinea>>({});
  const [marcarAgotado, setMarcarAgotado] = useState(true);
  /** La ventana de «¿Seguro?» antes de mandar los cambios: el cliente recibe un aviso y el pedido queda en espera. */
  const [confirmandoEnvio, setConfirmandoEnvio] = useState(false);
  /** La línea para la que se está eligiendo otro producto. */
  const [eligiendo, setEligiendo] = useState<string | null>(null);
  const [buscar, setBuscar] = useState('');

  const catalogo = useMemo(() => productos.filter((p) => p.negocioId === pedido.negocioId), [productos, pedido.negocioId]);
  const enElPedido = useMemo(() => new Set(lineas.map((l) => l.productoId).filter(Boolean) as string[]), [lineas]);

  const poner = (id: string, d: DecisionLinea) => setDecisiones((x) => ({ ...x, [id]: d }));

  const totales = totalesDeRevision(lineas, decisiones, pedido.descuentoPct);
  const resultado = resultadoDeRevision(pedido.siFalta, lineas, decisiones);
  const cambios = cambiosParaEnviar(decisiones);
  const hayQueAgotar = lineas.some((l) => decisiones[l.id]?.tipo === 'sin_existencia' && l.productoId);
  const yaPagado = pedido.pagoEstado !== 'por_pagar';
  const salePeor = yaPagado && totales.total > pedido.total;
  const puedeEnviar = resultado !== 'sin_cambios' && !salePeor && !ocupado;
  const cancela = resultado === 'cancela_vacio' || resultado === 'cancela_cliente';

  /** Candidatos para cambiar `linea`: lo que hay, con precio, que no esté ya en el pedido ni elegido en otra línea. */
  const candidatos = (linea: LineaPedido) => {
    const elegidos = new Set(
      Object.entries(decisiones)
        .filter(([lid, d]) => lid !== linea.id && d.tipo === 'cambio')
        .map(([, d]) => (d.tipo === 'cambio' ? d.productoId : '')),
    );
    const q = sinAcentos(buscar.trim());
    return catalogo
      .filter((p) => sePuedePedir(p) && !enElPedido.has(p.id) && !elegidos.has(p.id) && (!q || sinAcentos(p.nombre).includes(q)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
      .slice(0, 6);
  };

  const textoResultado = (): { texto: string; tono: 'neutro' | 'aviso' | 'peligro' } => {
    switch (resultado) {
      case 'sin_cambios':
        return { texto: 'Marca qué productos no hay, cuáles solo hay en parte o cuáles cambias por otro.', tono: 'neutro' };
      case 'cancela_vacio':
        return { texto: 'Ya no quedaría ningún producto: el pedido se cancela.', tono: 'peligro' };
      case 'cancela_cliente':
        return { texto: 'Este cliente pidió «cancelar todo» si falta algo: el pedido se cancela.', tono: 'peligro' };
      case 'aplica_solo':
        return {
          texto:
            pedido.siFalta === 'quitar'
              ? 'El cliente ya había pedido que quites lo que falte: se aplica solo, sin preguntarle.'
              : 'El cliente ya había pedido algo parecido (y no sale más caro): se aplica solo, sin preguntarle.',
          tono: 'aviso',
        };
      default:
        return {
          texto: `Se los mandas al cliente y él decide (tiene ${MINUTOS_PARA_DECIDIR} minutos). Mientras tanto el pedido no se puede aceptar ni marcar listo; si no responde, se cancela y no cuenta como ausencia.`,
          tono: 'aviso',
        };
    }
  };
  const r = textoResultado();

  return (
    <View style={{ gap: 10 }}>
      <View style={{ gap: 3 }}>
        <T size={16} weight={800}>
          Revisar producto por producto
        </T>
        <T size={13} lh={1.4} color={C.muted}>
          Marca lo que no tienes. {textoSiFalta(pedido.siFalta, 'comerciante')} Revisión {pedido.revisiones + 1} de {MAX_REVISIONES}.
        </T>
      </View>

      <Group>
        {lineas.map((l) => {
          const d = decisiones[l.id] ?? { tipo: 'hay' as const };
          const prodOriginal = l.productoId ? catalogo.find((p) => p.id === l.productoId) : undefined;
          const paso = pasoCantidad(l.unidad, prodOriginal?.medios);
          const puedeParcial = redondear(l.cantidad - paso) > 0;
          const res = lineaResultante(l, d);
          return (
            <View key={l.id} style={{ gap: 8, paddingVertical: 11, paddingHorizontal: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
                  <T size={15} weight={600} style={res.quitada ? { textDecorationLine: 'line-through', color: C.muted } : undefined}>
                    {l.nombre}
                  </T>
                  <T size={12} color={C.muted}>
                    Pidió {cantidadConUnidad(l.cantidad, l.unidad)} × {dinero(l.precio)}
                  </T>
                </View>
                <T size={15} weight={700} color={res.quitada ? C.muted : C.ink}>
                  {dinero(res.importe)}
                </T>
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Chip label="Sí hay" size={13} h={34} px={12} tone="green" marca active={d.tipo === 'hay'} onPress={() => poner(l.id, { tipo: 'hay' })} />
                <Chip label="No hay" size={13} h={34} px={12} marca active={d.tipo === 'sin_existencia'} onPress={() => poner(l.id, { tipo: 'sin_existencia' })} />
                {puedeParcial ? (
                  <Chip
                    label="Solo hay un poco"
                    size={13}
                    h={34}
                    px={12}
                    marca
                    active={d.tipo === 'parcial'}
                    onPress={() => poner(l.id, { tipo: 'parcial', cantidad: redondear(l.cantidad - paso) })}
                  />
                ) : null}
                <Chip
                  label="Cambiar por otro"
                  size={13}
                  h={34}
                  px={12}
                  marca
                  active={d.tipo === 'cambio'}
                  onPress={() => {
                    setBuscar('');
                    setEligiendo(eligiendo === l.id ? null : l.id);
                  }}
                />
              </View>

              {d.tipo === 'parcial' ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <T size={13} color={C.muted} style={{ flex: 1 }}>
                    Solo hay
                  </T>
                  <Stepper
                    chico
                    cantidad={d.cantidad}
                    etiqueta={l.nombre}
                    onMenos={() => poner(l.id, { tipo: 'parcial', cantidad: Math.max(paso, redondear(d.cantidad - paso)) })}
                    onMas={() => poner(l.id, { tipo: 'parcial', cantidad: Math.min(redondear(l.cantidad - paso), redondear(d.cantidad + paso)) })}
                    masDeshabilitado={redondear(d.cantidad + paso) > redondear(l.cantidad - paso)}
                  />
                  <T size={13} color={C.muted}>
                    {l.unidad}
                  </T>
                </View>
              ) : null}

              {d.tipo === 'cambio' ? (
                <View style={{ gap: 6, padding: 10, borderRadius: 12, backgroundColor: C.amberTint }}>
                  <T size={13} weight={700} color={C.amberDeep}>
                    Lo cambias por: {d.nombre}
                  </T>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <T size={13} color={C.amberDeep} style={{ flex: 1 }}>
                      {dinero(d.precio)} por {d.unidad}
                    </T>
                    <Stepper
                      chico
                      cantidad={d.cantidad}
                      etiqueta={d.nombre}
                      onMenos={() => poner(l.id, { ...d, cantidad: Math.max(pasoDe(catalogo, d.productoId, d.unidad), redondear(d.cantidad - pasoDe(catalogo, d.productoId, d.unidad))) })}
                      onMas={() => {
                        const prod = catalogo.find((p) => p.id === d.productoId);
                        const tope = prod ? disponibleParaPedir(prod) : d.cantidad;
                        poner(l.id, { ...d, cantidad: Math.min(tope, redondear(d.cantidad + pasoDe(catalogo, d.productoId, d.unidad))) });
                      }}
                    />
                  </View>
                </View>
              ) : null}

              {eligiendo === l.id ? (
                <View style={{ gap: 6 }}>
                  <TextInput
                    value={buscar}
                    onChangeText={setBuscar}
                    placeholder="Busca el producto con el que lo cambias"
                    placeholderTextColor={C.placeholder}
                    accessibilityLabel="Buscar producto para el cambio"
                    style={{
                      height: 44,
                      paddingHorizontal: 14,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: C.input,
                      backgroundColor: C.white,
                      fontFamily: FONT[400],
                      fontSize: 14,
                      color: C.ink,
                    }}
                  />
                  {candidatos(l).length === 0 ? (
                    <T size={13} color={C.muted}>
                      No encontramos productos disponibles con ese nombre.
                    </T>
                  ) : (
                    candidatos(l).map((p) => (
                      <Pressable
                        key={p.id}
                        accessibilityRole="button"
                        accessibilityLabel={`Cambiar por ${p.nombre}`}
                        onPress={() => {
                          poner(l.id, {
                            tipo: 'cambio',
                            productoId: p.id,
                            nombre: p.nombre,
                            unidad: p.unidad,
                            precio: p.precio ?? 0,
                            cantidad: Math.min(l.cantidad, disponibleParaPedir(p)),
                          });
                          setEligiendo(null);
                        }}
                        style={({ pressed }) => ({
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 8,
                          paddingVertical: 10,
                          paddingHorizontal: 12,
                          borderRadius: 12,
                          backgroundColor: pressed ? C.greenTint : C.grey,
                        })}
                      >
                        <T size={14} weight={600} style={{ flex: 1 }} numberOfLines={1}>
                          {p.nombre}
                        </T>
                        <T size={13} weight={700}>
                          {dinero(p.precio ?? 0)} / {p.unidad}
                        </T>
                      </Pressable>
                    ))
                  )}
                </View>
              ) : null}
            </View>
          );
        })}
      </Group>

      <Card style={{ gap: 8, padding: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <T size={14} weight={700}>
            El pedido quedaría en
          </T>
          <T size={18} weight={800}>
            {dinero(totales.total)}
          </T>
        </View>
        {totales.total !== pedido.total ? (
          <T size={12.5} color={C.muted}>
            Ahora está en {dinero(pedido.total)}
            {pedido.descuentoPct > 0 ? ` · ya incluye el ${pedido.descuentoPct}% de cliente frecuente` : ''}.
          </T>
        ) : null}
        <T size={13} lh={1.4} weight={600} color={r.tono === 'peligro' ? C.red : r.tono === 'aviso' ? C.amberText : C.muted}>
          {r.texto}
        </T>
        {salePeor ? (
          <T size={13} lh={1.4} weight={700} color={C.red} accessibilityRole="alert">
            Este pedido ya tiene un pago registrado: el cambio no puede salir más caro que {dinero(pedido.total)}.
          </T>
        ) : null}
        {yaPagado && totales.total < pedido.total && resultado !== 'sin_cambios' ? (
          <T size={13} lh={1.4} color={C.muted}>
            Como el cliente ya había pagado, le tendrás que devolver {dinero(redondear(pedido.total - totales.total))}.
          </T>
        ) : null}
        {pedido.pago === 'transferencia' && !yaPagado && totales.total !== pedido.total && resultado !== 'sin_cambios' ? (
          <T size={13} lh={1.4} color={C.muted}>
            Si ya le habías mandado un link de pago por {dinero(pedido.total)}, se quita: tendrás que crear uno nuevo por el total nuevo.
          </T>
        ) : null}
      </Card>

      {hayQueAgotar ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T size={14} weight={700}>
              Marcar como «Agotado»
            </T>
            <T size={12.5} lh={1.4} color={C.muted}>
              Lo que ya no hay se oculta para que nadie más lo pida. Lo vuelves a activar cuando llegue.
            </T>
          </View>
          <Toggle value={marcarAgotado} onChange={setMarcarAgotado} label="Marcar como agotado lo que ya no hay" />
        </Card>
      ) : null}

      {error ? (
        <T size={14} weight={600} color={C.red} accessibilityRole="alert">
          {error}
        </T>
      ) : null}

      <Btn
        label={
          ocupado
            ? 'Un momento…'
            : cancela
              ? 'Cancelar el pedido'
              : resultado === 'aplica_solo'
                ? 'Aplicar los cambios'
                : 'Mandar los cambios al cliente'
        }
        variant={cancela ? 'danger' : 'primary'}
        disabled={!puedeEnviar}
        onPress={() => setConfirmandoEnvio(true)}
      />
      <Btn label="Cerrar sin cambiar nada" variant="outline" onPress={onCerrar} />

      <Confirmar
        visible={confirmandoEnvio}
        titulo={cancela ? '¿Cancelar el pedido?' : resultado === 'aplica_solo' ? '¿Aplicar los cambios?' : '¿Mandar los cambios al cliente?'}
        texto={`${r.texto}${totales.total !== pedido.total && !cancela ? ` El total queda en ${dinero(totales.total)} (ahora es ${dinero(pedido.total)}).` : ''}${hayQueAgotar && marcarAgotado ? ' Además se marca como agotado lo que ya no hay.' : ''}`}
        confirmar={cancela ? 'Sí, cancelar el pedido' : resultado === 'aplica_solo' ? 'Sí, aplicar' : 'Sí, mandar'}
        cancelar="Revisar"
        peligro={cancela}
        onCancelar={() => setConfirmandoEnvio(false)}
        onConfirmar={() => {
          setConfirmandoEnvio(false);
          onEnviar(cambios, hayQueAgotar && marcarAgotado);
        }}
      />
    </View>
  );
}

/** De cuánto en cuánto se cambia la cantidad de un producto del catálogo. */
function pasoDe(catalogo: Producto[], productoId: string, unidad: string): number {
  return pasoCantidad(unidad, catalogo.find((p) => p.id === productoId)?.medios);
}

/* ───────────────────────── el cliente decide ───────────────────────── */

export function CambiosDelCliente({
  pedido,
  lineas,
  negocio,
  ocupado,
  onDecidir,
}: {
  pedido: Pedido;
  lineas: LineaPedido[] | null;
  negocio: string;
  ocupado: boolean;
  onDecidir: (d: DecisionCambios) => void;
}) {
  const [confirmarCancelar, setConfirmarCancelar] = useState(false);
  /** «Aceptar» y «Solo lo que sí hay» cambian lo que pagas: antes de mandarlos se pregunta. */
  const [pregunta, setPregunta] = useState<null | 'aceptar' | 'solo'>(null);
  const decisiones = useMemo(() => Object.fromEntries((lineas ?? []).map((l) => [l.id, decisionDePropuesta(l.propuesta)])), [lineas]);
  const conPropuesta = (lineas ?? []).filter((l) => l.propuesta);
  const hayCambioPorOtro = conPropuesta.some((l) => l.propuesta?.tipo === 'cambio');
  const todo = lineas ? totalesDeRevision(lineas, decisiones, pedido.descuentoPct, 'todo') : null;
  const soloLoQueHay = lineas ? totalesDeRevision(lineas, decisiones, pedido.descuentoPct, 'solo_disponible') : null;
  const yaPagado = pedido.pagoEstado !== 'por_pagar';
  // Si ya no quedaría nada, «aceptar» equivale a cancelar: se avisa con claridad.
  const quedaNada = !!todo && todo.quedan === 0;

  return (
    <Card style={{ gap: 12, padding: 16, borderColor: C.amber, backgroundColor: C.amberTint }}>
      <T size={16} weight={800} lh={1.3} color={C.amberDeep}>
        «{negocio}» cambió productos de tu pedido
      </T>
      {lineas === null ? (
        <T size={13} color={C.amberDeep}>
          Cargando los cambios…
        </T>
      ) : (
        <View style={{ gap: 6 }}>
          {conPropuesta.map((l) => (
            <View key={l.id} style={{ gap: 1 }}>
              <T size={14} weight={700} color={C.amberDeep}>
                {l.nombre}
              </T>
              <T size={13} lh={1.35} color={C.amberDeep}>
                {textoPropuesta(l)}
                {l.propuesta?.tipo === 'parcial' ? ` (pediste ${cantidadConUnidad(l.cantidad, l.unidad)})` : ''}
              </T>
            </View>
          ))}
          {lineas.length > conPropuesta.length ? (
            <T size={13} color={C.amberDeep}>
              {lineas.length - conPropuesta.length === 1 ? 'El otro producto sigue igual.' : `Los otros ${lineas.length - conPropuesta.length} productos siguen igual.`}
            </T>
          ) : null}
        </View>
      )}

      {todo ? (
        <View style={{ gap: 2 }}>
          <T size={15} weight={800} color={C.amberDeep}>
            {quedaNada ? 'Ya no quedaría ningún producto' : `Total con los cambios: ${dinero(todo.total)}`}
            {!quedaNada && todo.total !== pedido.total ? ` (antes ${dinero(pedido.total)})` : ''}
          </T>
          {yaPagado && todo.total < pedido.total ? (
            <T size={12.5} lh={1.4} color={C.amberDeep}>
              Ya habías pagado: el negocio te devuelve {dinero(redondear(pedido.total - todo.total))}.
            </T>
          ) : null}
        </View>
      ) : null}

      <T size={12.5} lh={1.4} color={C.amberDeep}>
        Solo pagas lo que sí recibes. Si no respondes a tiempo, el pedido se cancela y tus productos se liberan (no cuenta como que no llegaste).
      </T>

      <View style={{ gap: 8 }}>
        <Btn
          label={ocupado ? 'Un momento…' : quedaNada ? 'Entendido, cancelar el pedido' : 'Aceptar los cambios'}
          disabled={ocupado || !lineas}
          onPress={() => (quedaNada ? setConfirmarCancelar(true) : setPregunta('aceptar'))}
        />
        {hayCambioPorOtro && soloLoQueHay && soloLoQueHay.quedan > 0 ? (
          <Btn
            label={`Solo lo que sí hay (${dinero(soloLoQueHay.total)})`}
            variant="outline"
            disabled={ocupado}
            onPress={() => setPregunta('solo')}
          />
        ) : null}
        {!quedaNada && !yaPagado ? <Btn label="Cancelar el pedido" variant="danger" disabled={ocupado} onPress={() => setConfirmarCancelar(true)} /> : null}
        {yaPagado ? (
          <T size={12.5} lh={1.4} color={C.amberDeep}>
            Como ya hay un pago registrado, para cancelar escríbele al negocio por el chat.
          </T>
        ) : null}
      </View>

      <Confirmar
        visible={pregunta !== null}
        titulo={pregunta === 'solo' ? '¿Quedarte solo con lo que sí hay?' : '¿Aceptar los cambios?'}
        texto={
          pregunta === 'solo' && soloLoQueHay
            ? `Se quita lo que no hay y lo que quería cambiarte por otro producto. Tu pedido queda en ${dinero(soloLoQueHay.total)} (ahora es ${dinero(pedido.total)}).`
            : `Tu pedido queda con los cambios${todo ? ` y en ${dinero(todo.total)} (ahora es ${dinero(pedido.total)})` : ''}. Solo pagas lo que sí recibes.`
        }
        confirmar={pregunta === 'solo' ? 'Sí, solo lo que hay' : 'Sí, aceptar'}
        cancelar="Revisar"
        onCancelar={() => setPregunta(null)}
        onConfirmar={() => {
          const d = pregunta === 'solo' ? 'solo_disponible' : 'aceptar';
          setPregunta(null);
          onDecidir(d);
        }}
      />

      <Confirmar
        visible={confirmarCancelar}
        titulo={quedaNada ? '¿Cancelar el pedido?' : '¿Cancelar tu pedido?'}
        texto={quedaNada ? 'Ya no quedaría ningún producto, así que el pedido se cancela. No cuenta como que no llegaste.' : 'Los productos se liberan para otros clientes. No cuenta como que no llegaste.'}
        confirmar="Sí, cancelar"
        cancelar="No"
        peligro
        onCancelar={() => setConfirmarCancelar(false)}
        onConfirmar={() => {
          setConfirmarCancelar(false);
          onDecidir('cancelar');
        }}
      />
    </Card>
  );
}

/* ───────────────────────── lo que ya se cambió ───────────────────────── */

export function HistorialCambios({ pedido }: { pedido: Pedido }) {
  if (pedido.cambios.length === 0) return null;
  return (
    <Card style={{ gap: 6, padding: 14 }}>
      <T size={14} weight={800}>
        Cambios que se hicieron
      </T>
      {pedido.cambios.map((c, i) => (
        <T key={i} size={13} lh={1.4} color={C.greyText}>
          • {textoCambio(c)}
        </T>
      ))}
      {pedido.totalAntes != null && pedido.totalAntes !== pedido.total ? (
        <T size={13} weight={700} lh={1.4}>
          Total: {dinero(pedido.total)} (al apartar era {dinero(pedido.totalAntes)})
        </T>
      ) : null}
    </Card>
  );
}
