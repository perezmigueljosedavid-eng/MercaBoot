import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { nombreCategoria, textoEtiquetas } from '../../data/contenido';
import type { CategoriaProducto } from '../../data/tipos';
import { perfilDeProducto } from '../../ia/ingredientes';
import { useBoti } from '../../lib/boti';
import { avisoSinPublicados, textoBorradores, textoPublicar } from '../../lib/borradores';
import { DESDE_CUANTOS, filtrarProductos, POR_PAGINA } from '../../lib/listaProductos';
import { cantidadTexto } from '../../lib/pedidos';
import { useStore } from '../../store';
import { haceCuanto, textoPrecio } from '../../ui/bits';
import { useAvisoRapido } from '../../ui/AvisoRapido';
import { BuscadorProductos, VerMas } from '../../ui/BuscadorProductos';
import { FotoProducto } from '../../ui/FotoProducto';
import { Icon, IconName } from '../../ui/Icon';
import { Btn, Card, Chip, Group, Screen } from '../../ui/kit';
import { Confirmar } from '../../ui/Dialogo';
import { T } from '../../ui/T';
import { C } from '../../ui/theme';

type Filtro = 'todos' | 'hay' | 'agotado' | 'borrador';

/** Un atajo a una herramienta para tiendas con muchos productos. */
function Herramienta({ icono, titulo, texto, ruta }: { icono: IconName; titulo: string; texto: string; ruta: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${titulo}. ${texto}`}
      onPress={() => router.push(ruta as never)}
      style={({ pressed }) => ({ flexBasis: '48%', flexGrow: 1, opacity: pressed ? 0.75 : 1 })}
    >
      <Card r={16} style={{ gap: 6, padding: 14 }}>
        <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: C.greenTint, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icono} size={19} color={C.green} />
        </View>
        <T size={14} weight={700}>
          {titulo}
        </T>
        <T size={12} lh={1.35} color={C.muted}>
          {texto}
        </T>
      </Card>
    </Pressable>
  );
}

export default function MisProductos() {
  const { s, negocio, publicarProductos } = useStore();
  const { decir } = useBoti();
  // Al marcar «agotado» o «disponible» aparece el botón «Avisar a mis clientes»
  const { cambiar, cartel } = useAvisoRapido();
  const [q, setQ] = useState('');
  const [categoria, setCategoria] = useState<CategoriaProducto | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [limite, setLimite] = useState(POR_PAGINA);
  /** Los borradores que se van a publicar (se le pregunta antes: los clientes los ven al momento). */
  const [porPublicar, setPorPublicar] = useState<{ ids: string[]; nombres: string[] } | null>(null);
  const [publicando, setPublicando] = useState(false);
  const [errorPublicar, setErrorPublicar] = useState('');

  const propios = useMemo(() => s.productos.filter((p) => negocio && p.negocioId === negocio.id), [s.productos, negocio]);
  const borradores = useMemo(() => s.borradores.filter((p) => negocio && p.negocioId === negocio.id), [s.borradores, negocio]);
  const base = filtro === 'borrador' ? borradores : propios;
  const lista = useMemo(
    () => filtrarProductos(base, q, categoria).filter((p) => (filtro === 'todos' || filtro === 'borrador' ? true : filtro === 'hay' ? p.disponible : !p.disponible)),
    [base, q, categoria, filtro],
  );
  if (!negocio) return null;

  const hay = propios.filter((p) => p.disponible).length;
  const agotados = propios.length - hay;
  const sinPublicados = avisoSinPublicados(propios.length, borradores.length);

  async function confirmarPublicar() {
    if (!porPublicar || publicando) return;
    setPublicando(true);
    setErrorPublicar('');
    const err = await publicarProductos(porPublicar.ids);
    setPublicando(false);
    if (err) {
      setPorPublicar(null);
      return setErrorPublicar(err);
    }
    const n = porPublicar.ids.length;
    setPorPublicar(null);
    // Si ya no queda ninguno, se vuelve a la lista de lo publicado
    if (n >= borradores.length) setFiltro('todos');
    decir(n === 1 ? '¡Publicado! Tus clientes ya lo ven.' : `¡Publicados! Tus clientes ya ven ${n} productos más.`, { pose: 'palma', emocion: 'celebra', ms: 4000 });
  }
  const visibles = lista.slice(0, limite);
  const restantes = lista.length - visibles.length;
  const cambiarFiltro = (f: Filtro) => {
    setFiltro(f);
    setLimite(POR_PAGINA);
  };

  return (
    <Screen overlay={cartel} contentStyle={{ gap: 16, paddingTop: 16, paddingHorizontal: 20, paddingBottom: 24 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T size={24} weight={800} ls={-0.02}>
            Mis productos
          </T>
          <T size={13} color={C.muted}>
            {propios.length
              ? `${hay} ${hay === 1 ? 'disponible' : 'disponibles'} · ${agotados} ${agotados === 1 ? 'agotado' : 'agotados'}${borradores.length ? ` · ${textoBorradores(borradores.length)}` : ''}`
              : borradores.length
                ? textoBorradores(borradores.length) + ' sin publicar'
                : 'Escribe tú mismo lo que vendes'}
          </T>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/producto-form')}
          style={{ height: 44, paddingHorizontal: 16, borderRadius: 14, backgroundColor: C.green, flexDirection: 'row', alignItems: 'center', gap: 6 }}
        >
          <Icon name="plus" size={18} color={C.white} />
          <T size={14} weight={700} color={C.white}>
            Agregar
          </T>
        </Pressable>
      </View>

      {/* Para tiendas con muchos productos: nada se hace uno por uno */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {propios.length > 0 ? <Herramienta icono="tag" titulo="Precios de hoy" texto="Cambia muchos precios o marca lo que se acabó, todo en una pantalla." ruta="/precios-de-hoy" /> : null}
        <Herramienta icono="box" titulo="Catálogo Mercaboot" texto="Elige de una lista lo que vendes y se agrega de golpe, sin escribir uno por uno." ruta="/catalogo" />
        <Herramienta icono="upload" titulo="Importar mi lista" texto="Desde Excel, Google Sheets o una foto de tu lista de precios. También sirve para cambiar precios." ruta="/importar-productos" />
        <Herramienta icono="scan" titulo="Escanear código" texto="Apunta la cámara al código de barras de un producto y se escribe el nombre solo." ruta="/escanear" />
        <Herramienta icono="clock" titulo="Horario" texto="Pon tus horas una vez y la app abre y cierra tu negocio sola." ruta="/horario" />
      </View>

      {base.length > DESDE_CUANTOS ? (
        <BuscadorProductos
          productos={base}
          busqueda={q}
          onBusqueda={(t) => {
            setQ(t);
            setLimite(POR_PAGINA);
          }}
          categoria={categoria}
          onCategoria={(c) => {
            setCategoria(c);
            setLimite(POR_PAGINA);
          }}
          placeholder="Buscar en mis productos"
        />
      ) : null}

      {propios.length || borradores.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label="Todos" h={38} px={14} size={13} active={filtro === 'todos'} onPress={() => cambiarFiltro('todos')} />
          <Chip label="Disponibles" h={38} px={14} size={13} active={filtro === 'hay'} onPress={() => cambiarFiltro('hay')} />
          <Chip label="Agotados" h={38} px={14} size={13} active={filtro === 'agotado'} onPress={() => cambiarFiltro('agotado')} />
          {borradores.length ? <Chip label={`Borradores (${borradores.length})`} h={38} px={14} size={13} active={filtro === 'borrador'} onPress={() => cambiarFiltro('borrador')} /> : null}
        </View>
      ) : null}

      {errorPublicar ? (
        <T size={14} weight={600} color={C.red} accessibilityRole="alert">
          {errorPublicar}
        </T>
      ) : null}

      {filtro === 'borrador' ? (
        <Card style={{ gap: 10, padding: 16, borderColor: C.amber, backgroundColor: C.amberTint }}>
          <T size={15} weight={800} color={C.amberDeep}>
            Solo tú ves tus borradores
          </T>
          <T size={13} lh={1.4} color={C.amberDeep}>
            Tus clientes no los ven ni los pueden pedir hasta que los publiques. Cuando uno esté listo, toca «Publicar».
          </T>
          {borradores.length > 1 ? (
            <Btn
              label={`Publicar los ${borradores.length} borradores`}
              h={46}
              size={14}
              onPress={() => setPorPublicar({ ids: borradores.map((b) => b.id), nombres: borradores.map((b) => b.nombre) })}
            />
          ) : null}
        </Card>
      ) : borradores.length > 0 && filtro === 'todos' && propios.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Tienes ${textoBorradores(borradores.length)} sin publicar. Ver`}
          onPress={() => cambiarFiltro('borrador')}
          style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
        >
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderColor: C.amber, backgroundColor: C.amberTint }}>
            <T size={14} weight={700} color={C.amberDeep} style={{ flex: 1 }}>
              Tienes {textoBorradores(borradores.length)} sin publicar
            </T>
            <T size={13} weight={700} color={C.amberDeep}>
              Ver
            </T>
          </Card>
        </Pressable>
      ) : null}

      {propios.length === 0 && borradores.length > 0 && filtro !== 'borrador' && sinPublicados ? (
        <Card style={{ gap: 6, padding: 16, borderColor: C.amber, backgroundColor: C.amberTint }}>
          <T size={14} lh={1.4} weight={700} color={C.amberDeep}>
            {sinPublicados}
          </T>
        </Card>
      ) : null}

      {propios.length === 0 && borradores.length === 0 ? (
        <Card style={{ gap: 8, padding: 20 }}>
          <T size={16} weight={700}>
            Aún no has publicado productos
          </T>
          <T size={14} lh={1.45} color={C.muted}>
            Puedes escribir cada cosa que vendes (por ejemplo «Quesillo», «Fresas con crema» o «Comida corrida»), usar el «Catálogo Mercaboot» de arriba para agregar de golpe lo más común de tu tipo de negocio, o «Importar mi lista» si ya la tienes en una hoja de cálculo o en papel (le tomas una foto). Después solo ajustas los precios y marcas si hay o ya se acabó. Los clientes y el asistente lo verán al momento.
          </T>
        </Card>
      ) : lista.length === 0 ? (
        <T size={14} color={C.muted}>
          {propios.length === 0 && filtro !== 'borrador' ? '' : 'No hay productos con ese filtro.'}
        </T>
      ) : (
        <Group>
          {visibles.map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingLeft: 14, paddingRight: 12 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Editar ${p.nombre}`}
                onPress={() => router.push({ pathname: '/producto-form', params: { id: p.id } })}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 }}
              >
                <FotoProducto producto={p} size={44} r={11} />
                <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
                  <T size={15} weight={600} color={p.disponible ? C.ink : C.muted}>
                    {p.nombre}
                  </T>
                  {p.borrador ? (
                    <T size={12} weight={700} color={C.amberText}>
                      Borrador · solo tú lo ves
                    </T>
                  ) : null}
                  <T size={13} color={C.muted}>
                    {textoPrecio(p.precio, p.unidad)}
                    {p.porEncargo ? ' · por encargo' : ''}
                  </T>
                  {p.cantidad != null ? (
                    <T size={12} weight={600} color={p.cantidad <= 0 ? C.red : p.apartado > 0 ? C.amberText : C.greyText}>
                      Existencias: {cantidadTexto(p.cantidad)}
                      {p.apartado > 0 ? ` · ${cantidadTexto(p.apartado)} apartado${p.apartado === 1 ? '' : 's'}` : ''}
                    </T>
                  ) : null}
                  <T size={12} color={C.muted} numberOfLines={1}>
                    {[nombreCategoria(p.categoria), textoEtiquetas(perfilDeProducto(p, negocio.giro).etiquetas, 3)].filter(Boolean).join(' · ')} · {haceCuanto(p.actualizado)}
                  </T>
                </View>
              </Pressable>
              {p.borrador ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Publicar ${p.nombre}`}
                  onPress={() => setPorPublicar({ ids: [p.id], nombres: [p.nombre] })}
                  style={{ height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' }}
                >
                  <T size={12} weight={700} color={C.white}>
                    Publicar
                  </T>
                </Pressable>
              ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${p.nombre}: ${p.disponible ? 'Disponible' : 'Agotado'}. Tocar para cambiar`}
                onPress={() => (p.cantidad != null && p.cantidad <= 0 && !p.disponible ? router.push({ pathname: '/producto-form', params: { id: p.id } }) : cambiar(p))}
                style={{ height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: p.disponible ? C.greenTint : C.redTint, alignItems: 'center', justifyContent: 'center' }}
              >
                <T size={12} weight={700} color={p.disponible ? C.greenDark : C.red}>
                  {p.disponible ? (p.porEncargo ? 'Acepto pedidos' : 'Disponible') : p.porEncargo ? 'Sin pedidos' : 'Agotado'}
                </T>
              </Pressable>
              )}
            </View>
          ))}
        </Group>
      )}
      {restantes > 0 ? <VerMas restantes={restantes} onPress={() => setLimite((l) => l + POR_PAGINA)} /> : null}

      <Confirmar
        visible={porPublicar !== null}
        titulo={porPublicar ? textoPublicar(porPublicar.nombres).titulo : ''}
        texto={porPublicar ? textoPublicar(porPublicar.nombres).texto : ''}
        confirmar={publicando ? 'Publicando…' : 'Sí, publicar'}
        cancelar="Todavía no"
        onCancelar={() => (publicando ? undefined : setPorPublicar(null))}
        onConfirmar={() => void confirmarPublicar()}
      />
    </Screen>
  );
}
