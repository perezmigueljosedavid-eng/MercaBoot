import { grupoDeGiro, type GrupoGiro } from '../data/giros';
import type { Negocio, Producto, Resena } from '../data/tipos';

/**
 * «Asesor de tu negocio» (Boti): ideas sencillas para que un negocio pequeño se vea más atractivo, esté bien cuidado y crezca,
 * dentro y fuera de la app. Es código puro (sin pantallas, sin red y sin cámara) para poder probarlo.
 *
 *  - consejosDeLaApp     → lo que le falta al negocio en Mercaboot, según lo que tiene (con un botón para arreglarlo)
 *  - consejosParaNegocio → ideas generales y por tipo de negocio (fachada, exhibición, atención, precios, redes, crecer)
 *  - cuidadoDelNegocio   → lista de limpieza y mantenimiento (diario, semanal, mensual)
 *  - consejoDelDia       → un consejo que cambia cada día (para el inicio del comerciante)
 *  - interpretarConsejosIA → revisa lo que contesta la función del servidor cuando se manda la foto del negocio
 *
 * Los consejos funcionan sin internet y sin la IA; la foto es un extra. No se prometen ventas ni cifras: son ideas para probar.
 * Autor: José David Pérez Miguel
 */

export type Esfuerzo = 'rapido' | 'semana' | 'mes';
export type Costo = 'gratis' | 'poco' | 'medio';
export type AreaConsejo = 'app' | 'fachada' | 'exhibicion' | 'atencion' | 'precios' | 'redes' | 'crecer';

export interface Consejo {
  id: string;
  area: AreaConsejo;
  titulo: string;
  texto: string;
  esfuerzo: Esfuerzo;
  costo: Costo;
  /** Pantalla de la app donde se hace ahora mismo (si aplica). */
  ruta?: string;
  rutaTexto?: string;
}

export const NOMBRE_AREA: Record<AreaConsejo, string> = {
  app: 'En Mercaboot',
  fachada: 'Tu fachada y tu letrero',
  exhibicion: 'Cómo exhibes tus productos',
  atencion: 'Atención a tus clientes',
  precios: 'Precios y ofertas',
  redes: 'Que te encuentren',
  crecer: 'Para crecer',
};

export const TEXTO_ESFUERZO: Record<Esfuerzo, string> = { rapido: 'Hoy mismo', semana: 'Esta semana', mes: 'Con calma' };
export const TEXTO_COSTO: Record<Costo, string> = { gratis: 'Gratis', poco: 'Cuesta poco', medio: 'Algo de inversión' };

/* ───────── lo que tiene el negocio ───────── */

export interface Situacion {
  grupo: GrupoGiro;
  logo: boolean;
  descripcion: boolean;
  horario: boolean;
  ubicacion: boolean;
  telefono: boolean;
  productos: number;
  sinPrecio: number;
  sinFoto: number;
  agotados: number;
  borradores: number;
  avisosVigentes: number;
  resenas: number;
  promedio: number | null;
  frecuentes: number;
}

/** Junta lo que el asesor necesita saber del negocio. Los productos deben ser solo los publicados de ESE negocio. */
export function situacionDe(d: { negocio: Negocio; productos: Producto[]; borradores: number; avisosVigentes: number; resenas: Resena[]; frecuentes: number }): Situacion {
  const n = d.negocio;
  const conPuntos = d.resenas.filter((r) => Number.isFinite(r.estrellas) && r.estrellas > 0);
  const promedio = conPuntos.length ? conPuntos.reduce((s, r) => s + r.estrellas, 0) / conPuntos.length : null;
  return {
    grupo: grupoDeGiro(n.giro),
    logo: !!n.logoUri,
    descripcion: !!n.descripcion?.trim(),
    horario: !!n.horarioSemana || !!n.horario?.trim(),
    ubicacion: !!n.direccion?.trim() || n.lat != null || !!n.mapsUrl,
    telefono: !!n.telefono?.trim(),
    productos: d.productos.length,
    sinPrecio: d.productos.filter((p) => p.precio == null).length,
    sinFoto: d.productos.filter((p) => !p.tieneFoto).length,
    agotados: d.productos.filter((p) => !p.disponible).length,
    borradores: d.borradores,
    avisosVigentes: d.avisosVigentes,
    resenas: d.resenas.length,
    promedio,
    frecuentes: d.frecuentes,
  };
}

/* ───────── 1. lo que le falta al negocio en la app ───────── */

/** Lo más útil primero. Cada uno trae el botón que lleva a la pantalla donde se arregla. */
export function consejosDeLaApp(s: Situacion): Consejo[] {
  const l: Consejo[] = [];
  const a = (c: Consejo) => l.push(c);

  if (s.productos === 0) {
    a({ id: 'app-primeros', area: 'app', titulo: 'Sube tus primeros productos', texto: 'Un negocio sin productos a la vista no le da razones a nadie para buscarte. Empieza con 10 de los que más vendes: puedes sacarlos de una foto de tu lista, de Excel o del catálogo.', esfuerzo: 'rapido', costo: 'gratis', ruta: '/importar-productos', rutaTexto: 'Subir mis productos' });
  } else if (s.productos < 8) {
    a({ id: 'app-pocos', area: 'app', titulo: 'Muestra más de lo que vendes', texto: `Ahora se ven ${s.productos} productos. Si agregas lo que ya tienes en el mostrador, tus clientes encuentran más razones para pedirte y para buscarte.`, esfuerzo: 'semana', costo: 'gratis', ruta: '/comerciante/productos', rutaTexto: 'Agregar productos' });
  }
  if (s.sinPrecio > 0) {
    a({ id: 'app-sin-precio', area: 'app', titulo: s.sinPrecio === 1 ? 'Un producto no tiene precio' : `${s.sinPrecio} productos no tienen precio`, texto: 'La gente se anima más a pedir cuando ve cuánto cuesta. Ponles precio, aunque lo cambies mañana.', esfuerzo: 'rapido', costo: 'gratis', ruta: '/precios-de-hoy', rutaTexto: 'Poner precios' });
  }
  if (!s.descripcion) {
    a({ id: 'app-descripcion', area: 'app', titulo: 'Cuenta en una frase qué te hace especial', texto: 'Por ejemplo: «Tortillas hechas a mano desde 1998» o «Verdura fresca que llega cada mañana». Es lo primero que lee quien entra a tu negocio.', esfuerzo: 'rapido', costo: 'gratis', ruta: '/editar-negocio', rutaTexto: 'Escribir mi frase' });
  }
  if (!s.logo) {
    a({ id: 'app-logo', area: 'app', titulo: 'Ponle una imagen a tu negocio', texto: 'Con una foto de tu letrero, tu fachada o tu logo, tus clientes te reconocen al instante entre muchos negocios.', esfuerzo: 'rapido', costo: 'gratis', ruta: '/editar-negocio', rutaTexto: 'Poner mi imagen' });
  }
  if (!s.horario) {
    a({ id: 'app-horario', area: 'app', titulo: 'Di a qué hora abres', texto: 'Quien sabe tu horario viene a la hora correcta y no se lleva sorpresas. Si lo pones, Mercaboot abre y cierra tu negocio solito.', esfuerzo: 'rapido', costo: 'gratis', ruta: '/horario', rutaTexto: 'Poner mi horario' });
  }
  if (!s.ubicacion) {
    a({ id: 'app-ubicacion', area: 'app', titulo: 'Marca dónde estás', texto: 'Si tus clientes ven qué tan cerca estás, te eligen más fácil. Agrega tu dirección o tu punto en el mapa.', esfuerzo: 'rapido', costo: 'gratis', ruta: '/editar-negocio', rutaTexto: 'Poner mi ubicación' });
  }
  if (!s.telefono) {
    a({ id: 'app-telefono', area: 'app', titulo: 'Deja un teléfono o WhatsApp', texto: 'Hay clientes que prefieren llamar o escribirte para preguntar algo antes de ir.', esfuerzo: 'rapido', costo: 'gratis', ruta: '/editar-negocio', rutaTexto: 'Agregar mi teléfono' });
  }
  if (s.productos >= 4 && s.sinFoto / s.productos > 0.5) {
    a({ id: 'app-fotos', area: 'app', titulo: 'Las fotos ayudan a decidir', texto: 'Más de la mitad de tus productos no tiene foto. Toma las fotos junto a una ventana (luz natural), con un fondo limpio y de cerca.', esfuerzo: 'semana', costo: 'gratis', ruta: '/comerciante/productos', rutaTexto: 'Ver mis productos' });
  }
  if (s.productos >= 5 && s.agotados / s.productos > 0.4) {
    a({ id: 'app-agotados', area: 'app', titulo: 'Tienes muchos productos agotados', texto: 'Cuando alguien ve muchas cosas agotadas, piensa que tu negocio está vacío. Márcalas como disponibles cuando lleguen, o guárdalas como borrador por mientras.', esfuerzo: 'rapido', costo: 'gratis', ruta: '/comerciante/productos', rutaTexto: 'Revisar mis productos' });
  }
  if (s.borradores > 0) {
    a({ id: 'app-borradores', area: 'app', titulo: s.borradores === 1 ? 'Tienes un producto en borrador' : `Tienes ${s.borradores} productos en borrador`, texto: 'Nadie los ve todavía. Cuando estén listos, publícalos para que tus clientes los puedan pedir.', esfuerzo: 'rapido', costo: 'gratis', ruta: '/comerciante/productos', rutaTexto: 'Ver mis borradores' });
  }
  if (s.avisosVigentes === 0) {
    a({ id: 'app-aviso', area: 'app', titulo: 'Publica un aviso hoy', texto: 'Un aviso como «Hoy hay tortilla recién hecha» o «Llegó fruta nueva» le recuerda a tus clientes que sigues aquí.', esfuerzo: 'rapido', costo: 'gratis', ruta: '/comerciante/avisos', rutaTexto: 'Publicar un aviso' });
  }
  if (s.resenas === 0) {
    a({ id: 'app-resenas', area: 'app', titulo: 'Consigue tu primera reseña', texto: 'Cuando alguien queda contento, pídele con una sonrisa que te califique en la app. Las reseñas dan confianza a quien todavía no te conoce.', esfuerzo: 'semana', costo: 'gratis', ruta: '/compartir-negocio', rutaTexto: 'Compartir mi negocio' });
  } else if (s.promedio != null && s.resenas >= 3 && s.promedio < 4) {
    a({ id: 'app-resenas-mejorar', area: 'app', titulo: 'Lee lo que dicen tus clientes', texto: 'Tus reseñas pueden ayudarte a ver qué mejorar. Escoge un solo detalle (la espera, el trato, el orden) y mejóralo esta semana.', esfuerzo: 'semana', costo: 'gratis', ruta: '/mis-resenas', rutaTexto: 'Ver mis reseñas' });
  }
  if (s.frecuentes === 0) {
    a({ id: 'app-frecuentes', area: 'app', titulo: 'Premia a tus clientes de siempre', texto: 'Elige a quienes te compran seguido y dales algo: un descuento, un detalle o un cupón. Un cliente que se siente especial regresa.', esfuerzo: 'semana', costo: 'poco', ruta: '/clientes', rutaTexto: 'Elegir mis frecuentes' });
  }
  return l;
}

/* ───────── 2. ideas generales y por tipo de negocio ───────── */

const GENERALES: Consejo[] = [
  { id: 'fa-letrero', area: 'fachada', titulo: 'Que tu letrero se lea desde lejos', texto: 'Letras grandes y de un color que contraste con el fondo (oscuro sobre claro, o al revés). Pon tu nombre y lo que vendes. Si está despintado o chueco, retócalo o cámbialo por una lona.', esfuerzo: 'semana', costo: 'poco' },
  { id: 'fa-colores', area: 'fachada', titulo: 'Escoge uno o dos colores y úsalos siempre', texto: 'Usa los mismos colores en el letrero, el mandil o la playera, las bolsas y los carteles. Así te reconocen de lejos y tu negocio se ve más cuidado.', esfuerzo: 'semana', costo: 'poco' },
  { id: 'fa-entrada', area: 'fachada', titulo: 'Que la entrada invite a pasar', texto: 'Barre y lava la banqueta, abre la cortina completa y saca las cajas y bolsas que estorban. Desde la calle se tiene que ver limpio, ordenado y abierto.', esfuerzo: 'rapido', costo: 'gratis' },
  { id: 'fa-luz', area: 'fachada', titulo: 'Luz que invita', texto: 'Cambia los focos fundidos y pon una luz blanca y buena en la entrada y sobre el mostrador. Con buena luz todo se ve más limpio y de mejor calidad, y se nota que estás abierto en la tarde y en la noche.', esfuerzo: 'rapido', costo: 'poco' },
  { id: 'fa-pizarron', area: 'fachada', titulo: 'Un pizarrón o cartulina en la entrada', texto: 'Escribe lo de hoy: «Hay…», la promoción o el menú del día. Se cambia cada mañana, casi no cuesta y llama la atención de quien pasa.', esfuerzo: 'rapido', costo: 'gratis' },
  { id: 'fa-plantas', area: 'fachada', titulo: 'Un detalle que se note', texto: 'Una o dos plantas bien cuidadas, un mantel limpio o un cartel bonito dan buena imagen. Escoge algo que sí puedas mantener bien.', esfuerzo: 'semana', costo: 'poco' },

  { id: 'ex-ojos', area: 'exhibicion', titulo: 'Lo que más se vende, a la altura de los ojos', texto: 'Pon lo más pedido donde se vea y se alcance fácil. Lo que casi no sale, ponlo arriba o abajo.', esfuerzo: 'rapido', costo: 'gratis' },
  { id: 'ex-grupos', area: 'exhibicion', titulo: 'Junta lo que va junto', texto: 'Agrupa los productos por tipo o por uso para que la gente encuentre rápido lo que busca y vea cosas que también necesita.', esfuerzo: 'rapido', costo: 'gratis' },
  { id: 'ex-precios', area: 'exhibicion', titulo: 'Precios que se vean', texto: 'Una etiqueta o cartulina con el precio, escrita con letra grande y clara, da confianza. A nadie le gusta tener que preguntar todo.', esfuerzo: 'rapido', costo: 'gratis' },
  { id: 'ex-frente', area: 'exhibicion', titulo: 'Que no se vea vacío', texto: 'Cuando algo se va acabando, jala los productos hacia el frente del estante para que se vea surtido. Un estante lleno y parejo se ve mejor que uno con huecos.', esfuerzo: 'rapido', costo: 'gratis' },
  { id: 'ex-estrella', area: 'exhibicion', titulo: 'Un producto estrella al frente', texto: 'Escoge algo al día (lo más fresco, algo de temporada, una oferta) y ponlo en lugar especial con un cartelito.', esfuerzo: 'rapido', costo: 'gratis' },
  { id: 'ex-fotos', area: 'exhibicion', titulo: 'Fotos que dan ganas', texto: 'Para las fotos de la app: luz de ventana, fondo limpio, de cerca y sin otras cosas alrededor. Una buena foto con el celular alcanza.', esfuerzo: 'rapido', costo: 'gratis' },

  { id: 'at-saludo', area: 'atencion', titulo: 'Un saludo hace la diferencia', texto: 'Saluda con una sonrisa y un «¿qué se le ofrece?». Si puedes, aprende el nombre de tus clientes de siempre. Se sienten bienvenidos y regresan.', esfuerzo: 'rapido', costo: 'gratis' },
  { id: 'at-rapido', area: 'atencion', titulo: 'Contesta pronto', texto: 'Cuando te llegue un pedido o un mensaje en la app, contesta lo antes que puedas, aunque sea para decir «ya te atiendo». Quien espera mucho se va a otro lado.', esfuerzo: 'rapido', costo: 'gratis' },
  { id: 'at-alternativa', area: 'atencion', titulo: 'Si no tienes algo, ofrece otra cosa', texto: 'En lugar de solo decir «no hay», ofrece algo parecido o anota lo que pidieron. Eso también te dice qué podrías empezar a vender.', esfuerzo: 'rapido', costo: 'gratis' },
  { id: 'at-gracias', area: 'atencion', titulo: 'Da las gracias y pide su opinión', texto: 'Un «gracias, vuelva pronto» y un «¿todo estuvo bien?» cuestan nada. Si la persona queda contenta, invítala a calificarte en la app.', esfuerzo: 'rapido', costo: 'gratis' },

  { id: 'pr-pilon', area: 'precios', titulo: 'Date el gusto del pilón', texto: 'Ese regalito extra, como unas monedas de cambio en dulce, un chile, un cilantro o una probadita, cuesta poco y hace que te recuerden con cariño.', esfuerzo: 'rapido', costo: 'poco' },
  { id: 'pr-combos', area: 'precios', titulo: 'Arma paquetes o combos', texto: 'Junta cosas que se usan juntas a un precio fácil de recordar. A quien compra le ahorra pensar y a ti te ayuda a vender más de una cosa.', esfuerzo: 'semana', costo: 'gratis' },
  { id: 'pr-claro', area: 'precios', titulo: 'Precios claros y parejos', texto: 'Mira de vez en cuando lo que cobran negocios parecidos cerca de ti, sin copiar a ciegas: tú sabes lo que te cuesta a ti. Que el cliente no se lleve sorpresas al pagar.', esfuerzo: 'semana', costo: 'gratis' },
  { id: 'pr-oferta', area: 'precios', titulo: 'Una oferta de la semana', texto: 'Elige un producto que te convenga mover y ponle una oferta por pocos días. Avísalo con un aviso en la app y con un cartel.', esfuerzo: 'rapido', costo: 'gratis' },

  { id: 're-cartel', area: 'redes', titulo: 'Pega tu cartel con QR', texto: 'Imprime el cartel de «Comparte tu negocio» y ponlo en tu escaparate. Quien pasa lee el código y ve lo que hay hoy, sin tener que entrar a preguntar.', esfuerzo: 'rapido', costo: 'poco', ruta: '/compartir-negocio', rutaTexto: 'Abrir mi cartel' },
  { id: 're-whatsapp', area: 'redes', titulo: 'Manda tu enlace por WhatsApp', texto: 'Compártelo en tus grupos de vecinos, de la iglesia, de la escuela o de la colonia, y en tu estado de WhatsApp. Cuando puedas, pon también una foto de lo que hay hoy.', esfuerzo: 'rapido', costo: 'gratis', ruta: '/compartir-negocio', rutaTexto: 'Compartir mi negocio' },
  { id: 're-whatsapp-business', area: 'redes', titulo: 'Prueba WhatsApp Business', texto: 'Es una versión gratis de WhatsApp para negocios: deja poner tu horario, tu dirección, un catálogo y mensajes de bienvenida. Pídele a alguien de confianza que te ayude a instalarla.', esfuerzo: 'semana', costo: 'gratis' },
  { id: 're-mapa', area: 'redes', titulo: 'Aparece en el mapa de Google', texto: 'Puedes registrar tu negocio gratis en Google Maps con tu dirección, horario y fotos. Mucha gente busca ahí «tienda cerca de mí».', esfuerzo: 'semana', costo: 'gratis' },
  { id: 're-boca', area: 'redes', titulo: 'Que te recomienden', texto: 'Pídeles a tus clientes contentos que te recomienden con sus vecinos y su familia. La recomendación de alguien conocido vale más que cualquier anuncio.', esfuerzo: 'rapido', costo: 'gratis' },

  { id: 'cr-fiestas', area: 'crecer', titulo: 'Prepárate para las fechas fuertes', texto: 'Día de Muertos, posadas, Navidad, 10 de mayo, regreso a clases… Piensa dos o tres semanas antes qué te van a pedir y avisa con tiempo a tus clientes.', esfuerzo: 'mes', costo: 'poco' },
  { id: 'cr-cuaderno', area: 'crecer', titulo: 'Anota lo que vendes', texto: 'Un cuaderno basta: qué se vendió más y qué no se mueve. Así compras mejor y evitas que se eche a perder lo que sobra.', esfuerzo: 'semana', costo: 'gratis' },
  { id: 'cr-aliados', area: 'crecer', titulo: 'Hazte amigo de los negocios de tu cuadra', texto: 'Tú recomiendas a un vecino y él te recomienda a ti. Un negocio de tortillas y uno de verduras no compiten, se ayudan.', esfuerzo: 'semana', costo: 'gratis' },
  { id: 'cr-novedad', area: 'crecer', titulo: 'Prueba una novedad pequeña', texto: 'Una cosa nueva a la vez, en poca cantidad, para ver si gusta: un producto, un sabor, un combo. Si funciona, la sigues; si no, no pasó nada.', esfuerzo: 'mes', costo: 'poco' },
  { id: 'cr-domicilio', area: 'crecer', titulo: 'Entrega cerca de tu negocio', texto: 'Si puedes llevarles el pedido a vecinos de tu cuadra o tu colonia, mucha gente que no puede salir te va a preferir. Mercaboot te deja avisar si haces entregas y hasta dónde.', esfuerzo: 'semana', costo: 'poco', ruta: '/editar-negocio', rutaTexto: 'Revisar mis entregas' },
  { id: 'cr-volante', area: 'crecer', titulo: 'Una tarjeta o volante con tu QR', texto: 'Una tarjeta pequeña con tu nombre, tu horario y tu QR que puedas dejar en cada compra para que te vuelvan a encontrar y la compartan.', esfuerzo: 'mes', costo: 'poco' },
];

const POR_GRUPO: Record<GrupoGiro, Consejo[]> = {
  frescos: [
    { id: 'g-fr-frente', area: 'exhibicion', titulo: 'Lo fresco, al frente y bien acomodado', texto: 'Acomoda por colores, en cajas o canastas limpias, y pon al frente lo que se ve mejor. Retira cada día lo maltratado: una sola pieza fea hace dudar de todo lo demás.', esfuerzo: 'rapido', costo: 'gratis' },
    { id: 'g-fr-bascula', area: 'atencion', titulo: 'Que se vea que el peso es justo', texto: 'Mantén la báscula limpia, a la vista y en cero. Cuando el cliente ve cómo se pesa, confía más en ti.', esfuerzo: 'rapido', costo: 'gratis' },
    { id: 'g-fr-paquetes', area: 'precios', titulo: 'Paquetes para la comida de la semana', texto: 'Arma bolsas listas: «para caldo», «para ensalada», «para sopa». A quien no sabe qué cocinar le ahorras pensar.', esfuerzo: 'semana', costo: 'gratis' },
    { id: 'g-fr-temporada', area: 'precios', titulo: 'Lo de temporada, bien anunciado', texto: 'Lo que está en temporada suele estar más rico y más barato. Ponlo en el pizarrón y avísalo en la app cuando llegue.', esfuerzo: 'rapido', costo: 'gratis' },
  ],
  preparados: [
    { id: 'g-pr-menu', area: 'fachada', titulo: 'Un menú del día que se vea desde afuera', texto: 'Escribe en un pizarrón o lona lo que hay hoy y el precio, con letra grande. Quien pasa decide en segundos.', esfuerzo: 'rapido', costo: 'gratis' },
    { id: 'g-pr-vitrina', area: 'exhibicion', titulo: 'Que se antoje desde la calle', texto: 'Si se ve tu comida (la parrilla, la olla, la vitrina), mantén todo limpio y bien servido. Lo que se ve rico y limpio se vende solo.', esfuerzo: 'rapido', costo: 'gratis' },
    { id: 'g-pr-higiene', area: 'atencion', titulo: 'La limpieza se nota y tranquiliza', texto: 'Mandil limpio, cabello recogido, trapos limpios y mesas sin migajas. Es de lo primero que mira un cliente nuevo.', esfuerzo: 'rapido', costo: 'gratis' },
    { id: 'g-pr-combo', area: 'precios', titulo: 'Un combo fácil de pedir', texto: 'Platillo + bebida (+ postre) a un precio redondo. Es fácil de recordar y hace que el cliente gaste un poquito más contento.', esfuerzo: 'semana', costo: 'gratis' },
    { id: 'g-pr-recien', area: 'redes', titulo: 'Avisa cuando sale recién hecho', texto: 'Con un aviso rápido de «ya hay» o una foto en tu estado de WhatsApp, quienes viven cerca saben cuándo ir.', esfuerzo: 'rapido', costo: 'gratis' },
  ],
  postres: [
    { id: 'g-po-fotos', area: 'exhibicion', titulo: 'Fotos de tus antojos', texto: 'Los postres se venden con los ojos. Fotografíalos con luz natural, sobre un fondo liso y limpio.', esfuerzo: 'rapido', costo: 'gratis' },
    { id: 'g-po-encargo', area: 'crecer', titulo: 'Pedidos por encargo con tiempo', texto: 'Para cumpleaños, bodas y fechas especiales avisa cuántos días antes necesitas el pedido y recuerda anotar qué quiere el cliente.', esfuerzo: 'semana', costo: 'gratis' },
    { id: 'g-po-empaque', area: 'exhibicion', titulo: 'Un empaque que se vea bonito', texto: 'Una caja o bolsa limpia, un listón y una tarjetita con tu nombre y tu QR hacen que el regalo se vea especial y que te recomienden.', esfuerzo: 'semana', costo: 'poco' },
    { id: 'g-po-probadita', area: 'atencion', titulo: 'Una probadita convence', texto: 'Ofrece pedacitos de lo nuevo. Quien prueba y le gusta casi siempre se lleva algo.', esfuerzo: 'rapido', costo: 'poco' },
  ],
  bebidas: [
    { id: 'g-be-pizarron', area: 'fachada', titulo: 'Pizarrón de sabores y tamaños', texto: 'Escribe los sabores, tamaños y precios con letra grande y colores. Las bebidas se escogen rápido y con la vista.', esfuerzo: 'rapido', costo: 'gratis' },
    { id: 'g-be-temporada', area: 'precios', titulo: 'Piensa en el clima', texto: 'Con calor, algo bien frío y fresco al frente; con frío, algo caliente. Anúncialo en la entrada y en la app el mismo día.', esfuerzo: 'rapido', costo: 'gratis' },
    { id: 'g-be-sellos', area: 'precios', titulo: 'Una tarjeta de sellos', texto: 'Con cada compra un sello, y a los diez sellos una bebida de regalo. Cuesta poco y hace que te prefieran.', esfuerzo: 'semana', costo: 'poco' },
    { id: 'g-be-vaso', area: 'exhibicion', titulo: 'Un detalle en tu vaso o botella', texto: 'Un sello, una etiqueta con tu nombre o un popote de color hace que se acuerden de ti.', esfuerzo: 'semana', costo: 'poco' },
  ],
  otros: [
    { id: 'g-ot-uso', area: 'exhibicion', titulo: 'Acomoda por uso, no por tipo', texto: 'Por ejemplo, «todo para la tarea» o «todo para pintar». Así el cliente ve lo que le faltaba y se lo lleva.', esfuerzo: 'semana', costo: 'gratis' },
    { id: 'g-ot-temporada', area: 'crecer', titulo: 'Conoce tus temporadas', texto: 'Regreso a clases, fiestas, lluvias, frío… Cada giro tiene sus meses fuertes. Prepárate antes y avisa a tus clientes.', esfuerzo: 'mes', costo: 'poco' },
    { id: 'g-ot-buscaron', area: 'atencion', titulo: 'Pregunta qué buscaron y no encontraron', texto: 'Lo que te piden y no tienes es una pista de qué agregar. Mira el resumen del día de tu inicio y anota lo que más se repite.', esfuerzo: 'semana', costo: 'gratis' },
    { id: 'g-ot-mano', area: 'exhibicion', titulo: 'Lo que más piden, a la mano', texto: 'Lo que se vende todos los días, siempre a la vista y surtido. Lo que casi no se pide, atrás.', esfuerzo: 'rapido', costo: 'gratis' },
  ],
};

/** Ideas para cualquier negocio, empezando por las que son para su tipo de negocio. */
export function consejosParaNegocio(giro: string | GrupoGiro): Consejo[] {
  const grupo: GrupoGiro = giro === 'frescos' || giro === 'preparados' || giro === 'postres' || giro === 'bebidas' || giro === 'otros' ? giro : grupoDeGiro(giro);
  return [...POR_GRUPO[grupo], ...GENERALES];
}

/** Lo mismo, separado por tema (para mostrarlo ordenado). */
export function consejosPorArea(giro: string | GrupoGiro): { area: AreaConsejo; consejos: Consejo[] }[] {
  const todos = consejosParaNegocio(giro);
  const orden: AreaConsejo[] = ['fachada', 'exhibicion', 'atencion', 'precios', 'redes', 'crecer'];
  return orden.map((area) => ({ area, consejos: todos.filter((c) => c.area === area) })).filter((g) => g.consejos.length > 0);
}

/* ───────── 3. limpieza y mantenimiento ───────── */

export interface Cuidado {
  cuando: 'diario' | 'semanal' | 'mensual';
  titulo: string;
  tareas: string[];
}

/** Lista para cuidar el negocio. No es una norma: son costumbres que ayudan a que se vea bien y a evitar problemas. */
export const CUIDADO_DEL_NEGOCIO: Cuidado[] = [
  {
    cuando: 'diario',
    titulo: 'Cada día',
    tareas: [
      'Barrer y trapear la entrada y la banqueta de enfrente.',
      'Limpiar el mostrador, la vitrina y la báscula.',
      'Sacar la basura y lavar el bote.',
      'Quitar lo que ya no se ve bien o ya pasó de fecha.',
      'Acomodar los productos al frente y poner los precios a la vista.',
    ],
  },
  {
    cuando: 'semanal',
    titulo: 'Cada semana',
    tareas: [
      'Lavar vidrios, puerta o cortina y el letrero.',
      'Mover los estantes y limpiar atrás y abajo (con todo desconectado y seco).',
      'Cambiar los focos que no sirvan.',
      'Revisar las fechas de caducidad de lo empacado.',
      'Revisar que las etiquetas y los precios sigan siendo correctos.',
    ],
  },
  {
    cuando: 'mensual',
    titulo: 'Cada mes',
    tareas: [
      'Retocar la pintura, el letrero o la cortina donde se vea desgastado.',
      'Revisar cables, extensiones y enchufes: si ves alguno pelado, quemado o muy cargado, que lo revise un electricista.',
      'Revisar que haya paso libre en la entrada y que nada estorbe una salida.',
      'Cambiar la exhibición según la temporada o la fecha que viene.',
      'Preguntarle a tres clientes qué cambiarían de tu negocio.',
    ],
  },
];

/* ───────── 4. un consejo para cada día ───────── */

/** Número del día (en tiempo local de la persona), para que el consejo cambie cada día y no cada vez que se abre la app. */
export function numeroDeDia(fecha: Date): number {
  return Math.floor(Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()) / 86_400_000);
}

/** El consejo de hoy: alterna entre lo que le falta al negocio en la app y las ideas por tipo de negocio. Nunca falla (siempre hay consejos). */
export function consejoDelDia(s: Situacion, fecha: Date): Consejo {
  const dia = numeroDeDia(fecha);
  const faltantes = consejosDeLaApp(s);
  const ideas = consejosParaNegocio(s.grupo);
  if (faltantes.length > 0 && dia % 2 === 0) return faltantes[Math.floor(dia / 2) % faltantes.length];
  return ideas[Math.floor(dia / (faltantes.length > 0 ? 2 : 1)) % ideas.length];
}

/* ───────── 5. la foto: lo que contesta la función del servidor ───────── */

export type MotivoAsesor =
  | 'no_activada'
  | 'sin_sesion'
  | 'solo_comerciantes'
  | 'limite'
  | 'limite_diario'
  | 'ocupada'
  | 'no_disponible'
  | 'no_es_negocio'
  | 'sin_consejos'
  | 'foto_invalida'
  | 'respuesta_confusa';

export interface MejoraDeFoto {
  titulo: string;
  queHacer: string;
  esfuerzo: Esfuerzo;
  costo: Costo;
}

export type ResultadoAsesor =
  | { ok: true; resumen: string; loBueno: string[]; mejoras: MejoraDeFoto[]; primerPaso: string; nota: string }
  | { ok: false; motivo: MotivoAsesor; mensaje: string };

const MENSAJES: Record<MotivoAsesor, string> = {
  no_activada: 'El asesor con foto todavía no está activado en Mercaboot. Mientras tanto, aquí abajo tienes ideas para tu negocio que no necesitan foto.',
  sin_sesion: 'Tu sesión se cerró. Entra otra vez e inténtalo de nuevo.',
  solo_comerciantes: 'Esta función es solo para cuentas con negocio.',
  limite: 'Estás mandando fotos muy seguido. Espera un minuto e inténtalo de nuevo.',
  limite_diario: 'Ya usaste todas las fotos de hoy. Mañana puedes mandar más; mientras tanto revisa las ideas de abajo.',
  ocupada: 'Boti está muy ocupado ahora. Inténtalo otra vez en unos minutos.',
  no_disponible: 'No pudimos revisar la foto en este momento. Revisa tu internet e inténtalo otra vez.',
  no_es_negocio: 'No pude ver un negocio en esa foto. Párate frente a tu local o tu mostrador, con buena luz, y toma la foto completa.',
  sin_consejos: 'Con esa foto no se me ocurrieron ideas. Prueba con otra, más clara y de más lejos.',
  foto_invalida: 'Esa foto no se pudo usar. Prueba con otra.',
  respuesta_confusa: 'La respuesta salió confusa. Inténtalo otra vez con una foto más clara.',
};

export const mensajeDeAsesor = (motivo: MotivoAsesor): string => MENSAJES[motivo];

const fallo = (motivo: MotivoAsesor): ResultadoAsesor => ({ ok: false, motivo, mensaje: MENSAJES[motivo] });

/** Del código que manda la función al motivo que se le explica a la persona. */
export function motivoDeCodigoAsesor(codigo: unknown): MotivoAsesor {
  switch (codigo) {
    case 'ia_no_activada':
      return 'no_activada';
    case 'sin_sesion':
      return 'sin_sesion';
    case 'solo_comerciantes':
      return 'solo_comerciantes';
    case 'limite':
      return 'limite';
    case 'limite_diario':
      return 'limite_diario';
    case 'ia_ocupada':
      return 'ocupada';
    case 'no_es_negocio':
      return 'no_es_negocio';
    case 'sin_consejos':
      return 'sin_consejos';
    case 'imagen_invalida':
    case 'imagen_grande':
    case 'sin_imagen':
      return 'foto_invalida';
    case 'respuesta_invalida':
      return 'respuesta_confusa';
    default:
      return 'no_disponible';
  }
}

/** Lo máximo que se muestra (lo mismo que deja pasar el servidor). */
export const MAX_MEJORAS_FOTO = 6;
export const MAX_LO_BUENO_FOTO = 3;

const ESFUERZOS: readonly Esfuerzo[] = ['rapido', 'semana', 'mes'];
const COSTOS: readonly Costo[] = ['gratis', 'poco', 'medio'];

const limpiar = (v: unknown, max: number): string =>
  typeof v === 'string'
    ? v
        .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
        .trim()
    : '';

/** Revisa (otra vez, por si acaso) lo que mandó la función y lo convierte a lo que muestra la pantalla. */
export function interpretarConsejosIA(data: unknown): ResultadoAsesor {
  if (!data || typeof data !== 'object') return fallo('no_disponible');
  const r = data as Record<string, unknown>;
  if (r.ok !== true) return fallo(motivoDeCodigoAsesor(r.codigo));
  if (!Array.isArray(r.mejoras)) return fallo('respuesta_confusa');

  const mejoras: MejoraDeFoto[] = [];
  for (const x of r.mejoras) {
    if (!x || typeof x !== 'object' || mejoras.length >= MAX_MEJORAS_FOTO) continue;
    const o = x as Record<string, unknown>;
    const titulo = limpiar(o.titulo, 60);
    const queHacer = limpiar(o.que_hacer, 280);
    if (!titulo || !queHacer) continue;
    mejoras.push({
      titulo,
      queHacer,
      esfuerzo: ESFUERZOS.includes(o.esfuerzo as Esfuerzo) ? (o.esfuerzo as Esfuerzo) : 'semana',
      costo: COSTOS.includes(o.costo as Costo) ? (o.costo as Costo) : 'poco',
    });
  }
  if (mejoras.length === 0) return fallo('sin_consejos');

  const loBueno = Array.isArray(r.lo_bueno)
    ? r.lo_bueno
        .map((v) => limpiar(v, 140))
        .filter((t) => t !== '')
        .slice(0, MAX_LO_BUENO_FOTO)
    : [];
  return { ok: true, resumen: limpiar(r.resumen, 260), loBueno, mejoras, primerPaso: limpiar(r.primer_paso, 200), nota: limpiar(r.nota, 200) };
}
