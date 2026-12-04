import { consultar, ejecutarEnTransaccion } from '../config/db.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import type { EstadoPedido, Pedido, UsuarioAutenticado } from '../types/dominio.js';

export interface ItemSolicitudPedido {
  readonly productoId: string;
  readonly cantidad: number;
}

export interface EntradaCrearPedido {
  readonly compradorId: string;
  readonly cooperativaId: string;
  readonly items: readonly ItemSolicitudPedido[];
}

export interface ItemPedidoDetalle {
  readonly id: string;
  readonly productoId: string;
  readonly nombreProducto?: string;
  readonly unidad?: string;
  readonly cantidad: number;
  readonly precioUnitario: number;
  readonly subtotal: number;
}

export interface PedidoDetallado extends Pedido {
  readonly actualizadoEn?: Date;
  readonly items: readonly ItemPedidoDetalle[];
}

export interface FiltrosListadoPedidos {
  readonly estado?: EstadoPedido;
  readonly cooperativaId?: string;
  readonly pagina?: number;
  readonly limite?: number;
}

export interface ResultadoListadoPedidos {
  readonly pedidos: readonly Pedido[];
  readonly paginacion: {
    readonly pagina: number;
    readonly limite: number;
    readonly totalRegistros: number;
    readonly totalPaginas: number;
  };
}

interface ProductoBloqueado {
  readonly id: string;
  readonly cooperativaId: string;
  readonly precioUnitario: number;
  readonly stock: number;
}

const ESTADOS_VALIDOS: ReadonlySet<EstadoPedido> = new Set<EstadoPedido>([
  'pendiente',
  'confirmado',
  'enviado',
  'entregado',
  'cancelado',
]);

const TRANSICIONES_PERMITIDAS: Readonly<Record<EstadoPedido, ReadonlySet<EstadoPedido>>> = {
  pendiente: new Set<EstadoPedido>(['confirmado', 'cancelado']),
  confirmado: new Set<EstadoPedido>(['enviado', 'cancelado']),
  enviado: new Set<EstadoPedido>(['entregado']),
  entregado: new Set<EstadoPedido>(),
  cancelado: new Set<EstadoPedido>(),
};

const COLUMNAS_PEDIDO = `
  id,
  comprador_id AS "compradorId",
  cooperativa_id AS "cooperativaId",
  estado,
  total,
  creado_en AS "creadoEn",
  actualizado_en AS "actualizadoEn"
`;

function aCentavos(monto: number): number {
  return Math.round(monto * 100);
}

function desdeCentavos(centavos: number): number {
  return centavos / 100;
}

/**
 * Calcula `precioUnitario * cantidad` operando en centavos enteros para evitar errores IEEE-754.
 */
export function calcularSubtotalMonetario(precioUnitario: number, cantidad: number): number {
  return desdeCentavos(aCentavos(precioUnitario) * cantidad);
}

/**
 * Comprueba si un valor corresponde a un EstadoPedido válido del dominio.
 */
export function esEstadoPedidoValido(valor: unknown): valor is EstadoPedido {
  return typeof valor === 'string' && ESTADOS_VALIDOS.has(valor as EstadoPedido);
}

/**
 * Verifica si una transición entre estados del pedido respeta el ciclo de vida definido.
 */
export function esTransicionEstadoValida(
  estadoActual: EstadoPedido,
  nuevoEstado: EstadoPedido,
): boolean {
  return TRANSICIONES_PERMITIDAS[estadoActual].has(nuevoEstado);
}

/**
 * Evalúa si un usuario autenticado tiene permisos sobre un pedido para ejecutar una transición.
 */
export function puedeUsuarioCambiarEstadoPedido(
  pedido: Pick<Pedido, 'compradorId' | 'cooperativaId' | 'estado'>,
  nuevoEstado: EstadoPedido,
  usuario: UsuarioAutenticado,
): boolean {
  if (usuario.rol === 'administrador') {
    return true;
  }

  if (usuario.rol === 'comprador') {
    return (
      pedido.compradorId === usuario.id &&
      pedido.estado === 'pendiente' &&
      nuevoEstado === 'cancelado'
    );
  }

  if (usuario.rol === 'cooperativa') {
    return Boolean(usuario.cooperativaId && pedido.cooperativaId === usuario.cooperativaId);
  }

  return false;
}

/**
 * Evalúa si un usuario autenticado puede consultar un pedido específico (prevención de IDOR).
 */
export function puedeUsuarioVerPedido(
  pedido: Pick<Pedido, 'compradorId' | 'cooperativaId'>,
  usuario: UsuarioAutenticado,
): boolean {
  if (usuario.rol === 'administrador') {
    return true;
  }
  if (usuario.rol === 'comprador') {
    return pedido.compradorId === usuario.id;
  }
  if (usuario.rol === 'cooperativa') {
    return Boolean(usuario.cooperativaId && pedido.cooperativaId === usuario.cooperativaId);
  }
  return false;
}

/**
 * Lista pedidos de un comprador específico ordenados del más reciente al más antiguo.
 */
export async function listarPedidosPorComprador(compradorId: string): Promise<readonly Pedido[]> {
  const resultado = await consultar<Pedido>(
    `SELECT ${COLUMNAS_PEDIDO}
     FROM pedidos
     WHERE comprador_id = $1
     ORDER BY creado_en DESC`,
    [compradorId],
  );

  return resultado.rows;
}

/**
 * Lista pedidos aplicando alcance estricto por rol, filtros opcionales y paginación.
 */
export async function listarPedidos(
  usuario: UsuarioAutenticado,
  filtros: FiltrosListadoPedidos = {},
): Promise<ResultadoListadoPedidos> {
  const pagina = filtros.pagina ?? 1;
  const limite = filtros.limite ?? 20;

  if (!Number.isInteger(pagina) || pagina < 1) {
    throw new ErrorAplicacion('El parámetro pagina debe ser un entero mayor o igual a 1.', 400);
  }
  if (!Number.isInteger(limite) || limite < 1 || limite > 100) {
    throw new ErrorAplicacion('El parámetro limite debe estar entre 1 y 100.', 400);
  }

  const condiciones: string[] = [];
  const parametros: unknown[] = [];

  if (usuario.rol === 'comprador') {
    parametros.push(usuario.id);
    condiciones.push(`comprador_id = $${parametros.length}`);
  } else if (usuario.rol === 'cooperativa') {
    if (!usuario.cooperativaId) {
      throw new ErrorAplicacion('El usuario no pertenece a una cooperativa autorizada.', 403);
    }
    parametros.push(usuario.cooperativaId);
    condiciones.push(`cooperativa_id = $${parametros.length}`);
  }

  if (filtros.cooperativaId && usuario.rol !== 'cooperativa') {
    parametros.push(filtros.cooperativaId.trim());
    condiciones.push(`cooperativa_id = $${parametros.length}`);
  }

  if (filtros.estado) {
    parametros.push(filtros.estado);
    condiciones.push(`estado = $${parametros.length}`);
  }

  const clausulaWhere = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';

  const conteoResultado = await consultar<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM pedidos ${clausulaWhere}`,
    parametros,
  );
  const totalRegistros = Number(conteoResultado.rows[0]?.total ?? '0');
  const totalPaginas = Math.max(1, Math.ceil(totalRegistros / limite));
  const desplazamiento = (pagina - 1) * limite;

  const parametrosPaginados = [...parametros, limite, desplazamiento];
  const indiceLimite = parametros.length + 1;
  const indiceOffset = parametros.length + 2;

  const resultado = await consultar<Pedido>(
    `SELECT ${COLUMNAS_PEDIDO}
     FROM pedidos
     ${clausulaWhere}
     ORDER BY creado_en DESC
     LIMIT $${indiceLimite} OFFSET $${indiceOffset}`,
    parametrosPaginados,
  );

  return {
    pedidos: resultado.rows,
    paginacion: {
      pagina,
      limite,
      totalRegistros,
      totalPaginas,
    },
  };
}

/**
 * Obtiene el detalle completo de un pedido junto con sus ítems verificando permisos del usuario.
 */
export async function obtenerPedidoPorId(
  pedidoId: string,
  usuario: UsuarioAutenticado,
): Promise<PedidoDetallado> {
  if (!pedidoId.trim()) {
    throw new ErrorAplicacion('El identificador del pedido es obligatorio.', 400);
  }

  const consultaCabecera = await consultar<Pedido>(
    `SELECT ${COLUMNAS_PEDIDO}
     FROM pedidos
     WHERE id = $1`,
    [pedidoId.trim()],
  );

  const pedido = consultaCabecera.rows[0];
  if (!pedido) {
    throw new ErrorAplicacion('Pedido no encontrado.', 404);
  }

  if (!puedeUsuarioVerPedido(pedido, usuario)) {
    throw new ErrorAplicacion('No tienes permiso para acceder a este pedido.', 403);
  }

  const consultaItems = await consultar<ItemPedidoDetalle>(
    `SELECT ip.id,
            ip.producto_id AS "productoId",
            p.nombre AS "nombreProducto",
            p.unidad AS "unidad",
            ip.cantidad,
            ip.precio_unitario AS "precioUnitario",
            (ip.cantidad * ip.precio_unitario) AS "subtotal"
     FROM items_pedido ip
     INNER JOIN productos p ON p.id = ip.producto_id
     WHERE ip.pedido_id = $1
     ORDER BY p.nombre ASC`,
    [pedido.id],
  );

  return {
    ...pedido,
    items: consultaItems.rows,
  };
}

/**
 * Crea un pedido de forma atómica validando cooperativa, unicidad de ítems y stock con orden determinista.
 */
export async function crearPedido(entrada: EntradaCrearPedido): Promise<PedidoDetallado> {
  if (!entrada.cooperativaId.trim()) {
    throw new ErrorAplicacion('La cooperativa es obligatoria.', 400);
  }
  if (entrada.items.length === 0) {
    throw new ErrorAplicacion('El pedido debe incluir al menos un producto.', 400);
  }

  const productosVistos = new Set<string>();
  for (const item of entrada.items) {
    const idNormalizado = item.productoId.trim();
    if (!idNormalizado || !Number.isInteger(item.cantidad) || item.cantidad <= 0) {
      throw new ErrorAplicacion('Cada ítem debe tener productoId y cantidad entera positiva.', 400);
    }
    if (productosVistos.has(idNormalizado)) {
      throw new ErrorAplicacion('No se permiten productos duplicados en el mismo pedido.', 400);
    }
    productosVistos.add(idNormalizado);
  }

  // Orden determinista por productoId para evitar interbloqueos (deadlocks) con SELECT ... FOR UPDATE.
  const itemsOrdenados = [...entrada.items].sort((a, b) =>
    a.productoId.localeCompare(b.productoId),
  );

  return ejecutarEnTransaccion<PedidoDetallado>(async (cliente) => {
    const consultaCoop = await cliente.query<{ id: string; activa: boolean }>(
      'SELECT id, activa FROM cooperativas WHERE id = $1',
      [entrada.cooperativaId.trim()],
    );
    const cooperativa = consultaCoop.rows[0];
    if (!cooperativa || !cooperativa.activa) {
      throw new ErrorAplicacion('Cooperativa no encontrada o inactiva.', 404);
    }

    let totalEnCentavos = 0;
    const preciosPorProducto = new Map<string, number>();

    for (const item of itemsOrdenados) {
      const productoId = item.productoId.trim();
      const consultaProducto = await cliente.query<ProductoBloqueado>(
        `SELECT id, cooperativa_id AS "cooperativaId",
                precio_unitario AS "precioUnitario", stock
         FROM productos
         WHERE id = $1
         FOR UPDATE`,
        [productoId],
      );

      const producto = consultaProducto.rows[0];
      if (!producto) {
        throw new ErrorAplicacion(`Producto no encontrado: ${productoId}.`, 404);
      }
      if (producto.cooperativaId !== cooperativa.id) {
        throw new ErrorAplicacion(
          'Todos los productos deben pertenecer a la cooperativa indicada.',
          400,
        );
      }
      if (producto.stock < item.cantidad) {
        throw new ErrorAplicacion(`Stock insuficiente para el producto ${producto.id}.`, 409);
      }

      await cliente.query('UPDATE productos SET stock = stock - $1 WHERE id = $2', [
        item.cantidad,
        producto.id,
      ]);

      preciosPorProducto.set(producto.id, producto.precioUnitario);
      totalEnCentavos += aCentavos(producto.precioUnitario) * item.cantidad;
    }

    const totalPedido = desdeCentavos(totalEnCentavos);

    const consultaPedido = await cliente.query<Pedido>(
      `INSERT INTO pedidos (comprador_id, cooperativa_id, estado, total)
       VALUES ($1, $2, 'pendiente', $3)
       RETURNING ${COLUMNAS_PEDIDO}`,
      [entrada.compradorId, cooperativa.id, totalPedido],
    );

    const pedidoCreado = consultaPedido.rows[0];
    if (!pedidoCreado) {
      throw new ErrorAplicacion('No se pudo crear el pedido.', 500);
    }

    const itemsCreados: ItemPedidoDetalle[] = [];
    for (const item of entrada.items) {
      const productoId = item.productoId.trim();
      const precioUnitario = preciosPorProducto.get(productoId);
      if (precioUnitario === undefined) {
        throw new ErrorAplicacion('Error interno al calcular precio de ítem.', 500);
      }

      const insercionItem = await cliente.query<{ id: string }>(
        `INSERT INTO items_pedido (pedido_id, producto_id, cantidad, precio_unitario)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [pedidoCreado.id, productoId, item.cantidad, precioUnitario],
      );

      const filaItem = insercionItem.rows[0];
      if (!filaItem) {
        throw new ErrorAplicacion('No se pudo registrar el detalle del pedido.', 500);
      }

      itemsCreados.push({
        id: filaItem.id,
        productoId,
        cantidad: item.cantidad,
        precioUnitario,
        subtotal: calcularSubtotalMonetario(precioUnitario, item.cantidad),
      });
    }

    return {
      ...pedidoCreado,
      items: itemsCreados,
    };
  });
}

/**
 * Cambia el estado de un pedido validando permisos por rol, máquina de estados y restitución de stock al cancelar.
 */
export async function cambiarEstadoPedido(
  pedidoId: string,
  nuevoEstado: EstadoPedido,
  usuario: UsuarioAutenticado,
): Promise<Pedido> {
  if (!pedidoId.trim()) {
    throw new ErrorAplicacion('El identificador del pedido es obligatorio.', 400);
  }

  return ejecutarEnTransaccion<Pedido>(async (cliente) => {
    const consultaActual = await cliente.query<Pedido>(
      `SELECT ${COLUMNAS_PEDIDO}
       FROM pedidos
       WHERE id = $1
       FOR UPDATE`,
      [pedidoId.trim()],
    );

    const pedidoActual = consultaActual.rows[0];
    if (!pedidoActual) {
      throw new ErrorAplicacion('Pedido no encontrado.', 404);
    }

    if (!puedeUsuarioCambiarEstadoPedido(pedidoActual, nuevoEstado, usuario)) {
      throw new ErrorAplicacion('No tienes permisos para cambiar el estado de este pedido.', 403);
    }

    if (!esTransicionEstadoValida(pedidoActual.estado, nuevoEstado)) {
      throw new ErrorAplicacion(
        `Transición de estado no permitida de '${pedidoActual.estado}' a '${nuevoEstado}'.`,
        409,
      );
    }

    if (nuevoEstado === 'cancelado') {
      const consultaItems = await cliente.query<ItemSolicitudPedido>(
        `SELECT producto_id AS "productoId", cantidad
         FROM items_pedido
         WHERE pedido_id = $1
         ORDER BY producto_id ASC`,
        [pedidoActual.id],
      );

      for (const item of consultaItems.rows) {
        await cliente.query('UPDATE productos SET stock = stock + $1 WHERE id = $2', [
          item.cantidad,
          item.productoId,
        ]);
      }
    }

    const actualizacion = await cliente.query<Pedido>(
      `UPDATE pedidos
       SET estado = $1,
           actualizado_en = NOW()
       WHERE id = $2
       RETURNING ${COLUMNAS_PEDIDO}`,
      [nuevoEstado, pedidoActual.id],
    );

    const pedidoActualizado = actualizacion.rows[0];
    if (!pedidoActualizado) {
      throw new ErrorAplicacion('No se pudo actualizar el estado del pedido.', 500);
    }

    return pedidoActualizado;
  });
}
