import { randomUUID } from 'node:crypto';
import { consultar, ejecutarEnTransaccion } from '../config/db.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import type { EstadoPedido, Pedido, UsuarioAutenticado } from '../types/dominio.js';
import {
  aCentavos,
  desdeCentavos,
  multiplicarMontoPorCantidad,
  redondearMoneda,
} from '../utils/moneda.js';

export const MAXIMO_ITEMS_POR_PEDIDO = 50;
export const MAXIMO_UNIDADES_POR_ITEM = 1_000;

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
  readonly nombreComprador?: string;
  readonly nombreCooperativa?: string;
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
  readonly pedidos: readonly PedidoDetallado[];
  readonly paginacion: {
    readonly pagina: number;
    readonly limite: number;
    readonly totalRegistros: number;
    readonly totalPaginas: number;
  };
}

export interface VentaPorProducto {
  readonly productoId: string;
  readonly nombre: string;
  readonly unidades: number;
  readonly total: number;
}

export interface VentaPorMes {
  readonly mes: string;
  readonly pedidos: number;
  readonly total: number;
}

export interface ResumenVentasCooperativa {
  readonly cooperativa: {
    readonly id: string;
    readonly nombre: string;
    readonly region: string;
  };
  readonly totalVendidoAcumulado: number;
  readonly pedidosContabilizados: number;
  readonly ventasPorProducto: readonly VentaPorProducto[];
  readonly ventasPorMes: readonly VentaPorMes[];
}

interface ProductoBloqueado {
  readonly id: string;
  readonly nombre?: string;
  readonly unidad?: string;
  readonly cooperativaId: string;
  readonly precioUnitario: number | string;
  readonly stock: number | string;
  readonly activo?: boolean | number;
}

interface FilaItemConPedido extends ItemPedidoDetalle {
  readonly pedidoId: string;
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

function normalizarCabeceraPedido(
  fila: Pedido & { nombreComprador?: string; nombreCooperativa?: string },
): Pedido & { nombreComprador?: string; nombreCooperativa?: string } {
  return {
    id: fila.id,
    compradorId: fila.compradorId,
    cooperativaId: fila.cooperativaId,
    estado: fila.estado,
    total: redondearMoneda(fila.total),
    creadoEn: fila.creadoEn instanceof Date ? fila.creadoEn : new Date(String(fila.creadoEn)),
    ...(fila.actualizadoEn !== undefined
      ? {
          actualizadoEn:
            fila.actualizadoEn instanceof Date
              ? fila.actualizadoEn
              : new Date(String(fila.actualizadoEn)),
        }
      : {}),
    ...(fila.nombreComprador ? { nombreComprador: fila.nombreComprador } : {}),
    ...(fila.nombreCooperativa ? { nombreCooperativa: fila.nombreCooperativa } : {}),
  };
}

/**
 * Calcula `precioUnitario * cantidad` operando en centavos enteros para evitar errores IEEE-754.
 */
export function calcularSubtotalMonetario(precioUnitario: number, cantidad: number): number {
  return multiplicarMontoPorCantidad(precioUnitario, cantidad);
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
     WHERE comprador_id = ?
     ORDER BY creado_en DESC`,
    [compradorId],
  );

  return resultado.rows.map((fila) => normalizarCabeceraPedido(fila));
}

async function cargarItemsPorPedidos(
  pedidoIds: readonly string[],
): Promise<ReadonlyMap<string, readonly ItemPedidoDetalle[]>> {
  const mapa = new Map<string, ItemPedidoDetalle[]>();
  if (pedidoIds.length === 0) {
    return mapa;
  }

  const marcadores = pedidoIds.map(() => '?').join(', ');
  const consultaItems = await consultar<FilaItemConPedido>(
    `SELECT ip.id,
            ip.pedido_id AS "pedidoId",
            ip.producto_id AS "productoId",
            p.nombre AS "nombreProducto",
            p.unidad AS "unidad",
            ip.cantidad,
            ip.precio_unitario AS "precioUnitario",
            (ip.cantidad * ip.precio_unitario) AS "subtotal"
     FROM items_pedido ip
     INNER JOIN productos p ON p.id = ip.producto_id
     WHERE ip.pedido_id IN (${marcadores})
     ORDER BY p.nombre ASC`,
    pedidoIds,
  );

  for (const fila of consultaItems.rows) {
    const precioUnitario = desdeCentavos(aCentavos(fila.precioUnitario));
    const cantidad = Number(fila.cantidad);
    const itemNormalizado: ItemPedidoDetalle = {
      id: fila.id,
      productoId: fila.productoId,
      ...(fila.nombreProducto ? { nombreProducto: fila.nombreProducto } : {}),
      ...(fila.unidad ? { unidad: fila.unidad } : {}),
      cantidad,
      precioUnitario,
      subtotal: calcularSubtotalMonetario(precioUnitario, cantidad),
    };

    const lista = mapa.get(fila.pedidoId);
    if (lista) {
      lista.push(itemNormalizado);
    } else {
      mapa.set(fila.pedidoId, [itemNormalizado]);
    }
  }

  return mapa;
}

/**
 * Lista pedidos aplicando alcance estricto por rol, filtros opcionales, paginación y carga en lote de ítems (sin N+1).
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
    condiciones.push('p.comprador_id = ?');
  } else if (usuario.rol === 'cooperativa') {
    if (!usuario.cooperativaId) {
      throw new ErrorAplicacion('El usuario no pertenece a una cooperativa autorizada.', 403);
    }
    parametros.push(usuario.cooperativaId);
    condiciones.push('p.cooperativa_id = ?');
  }

  if (filtros.cooperativaId && usuario.rol !== 'cooperativa') {
    parametros.push(filtros.cooperativaId.trim());
    condiciones.push('p.cooperativa_id = ?');
  }

  if (filtros.estado) {
    parametros.push(filtros.estado);
    condiciones.push('p.estado = ?');
  }

  const clausulaWhere = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';

  const conteoResultado = await consultar<{ total: number | string }>(
    `SELECT COUNT(*) AS total FROM pedidos p ${clausulaWhere}`,
    parametros,
  );
  const totalRegistros = Number(conteoResultado.rows[0]?.total ?? 0);
  const totalPaginas = Math.max(1, Math.ceil(totalRegistros / limite));
  const desplazamiento = (pagina - 1) * limite;

  const resultado = await consultar<
    Pedido & { nombreComprador?: string; nombreCooperativa?: string }
  >(
    `SELECT p.id,
            p.comprador_id AS "compradorId",
            p.cooperativa_id AS "cooperativaId",
            p.estado,
            p.total,
            p.creado_en AS "creadoEn",
            p.actualizado_en AS "actualizadoEn",
            u.nombre AS "nombreComprador",
            c.nombre AS "nombreCooperativa"
     FROM pedidos p
     INNER JOIN usuarios u ON u.id = p.comprador_id
     INNER JOIN cooperativas c ON c.id = p.cooperativa_id
     ${clausulaWhere}
     ORDER BY p.creado_en DESC, p.id DESC
     LIMIT ? OFFSET ?`,
    [...parametros, limite, desplazamiento],
  );

  const cabeceras = resultado.rows.map((fila) => normalizarCabeceraPedido(fila));
  const itemsPorPedido = await cargarItemsPorPedidos(cabeceras.map((p) => p.id));

  const pedidosDetallados: PedidoDetallado[] = cabeceras.map((cabecera) => ({
    ...cabecera,
    items: itemsPorPedido.get(cabecera.id) ?? [],
  }));

  return {
    pedidos: pedidosDetallados,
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

  const consultaCabecera = await consultar<
    Pedido & { nombreComprador?: string; nombreCooperativa?: string }
  >(
    `SELECT p.id,
            p.comprador_id AS "compradorId",
            p.cooperativa_id AS "cooperativaId",
            p.estado,
            p.total,
            p.creado_en AS "creadoEn",
            p.actualizado_en AS "actualizadoEn",
            u.nombre AS "nombreComprador",
            c.nombre AS "nombreCooperativa"
     FROM pedidos p
     LEFT JOIN usuarios u ON u.id = p.comprador_id
     LEFT JOIN cooperativas c ON c.id = p.cooperativa_id
     WHERE p.id = ?`,
    [pedidoId.trim()],
  );

  const filaPedido = consultaCabecera.rows[0];
  if (!filaPedido) {
    throw new ErrorAplicacion('Pedido no encontrado.', 404);
  }

  const pedido = normalizarCabeceraPedido(filaPedido);
  if (!puedeUsuarioVerPedido(pedido, usuario)) {
    throw new ErrorAplicacion('No tienes permiso para acceder a este pedido.', 403);
  }

  const mapaItems = await cargarItemsPorPedidos([pedido.id]);

  return {
    ...pedido,
    items: mapaItems.get(pedido.id) ?? [],
  };
}

interface SolicitudPedidoValidada {
  readonly cooperativaId: string;
  readonly itemsNormalizados: readonly ItemSolicitudPedido[];
  readonly itemsOrdenadosParaBloqueo: readonly ItemSolicitudPedido[];
}

/**
 * Valida precondiciones de dominio (cooperativa no vacía, límites de cantidad, ausencia de duplicados)
 * y devuelve los ítems normalizados junto a su orden determinista para `SELECT ... FOR UPDATE`.
 */
function prepararSolicitudPedidoValidada(entrada: EntradaCrearPedido): SolicitudPedidoValidada {
  const cooperativaId = entrada.cooperativaId.trim();
  if (!cooperativaId) {
    throw new ErrorAplicacion('La cooperativa es obligatoria.', 400);
  }
  if (entrada.items.length === 0) {
    throw new ErrorAplicacion('El pedido debe incluir al menos un producto.', 400);
  }
  if (entrada.items.length > MAXIMO_ITEMS_POR_PEDIDO) {
    throw new ErrorAplicacion(
      `El pedido no puede superar ${MAXIMO_ITEMS_POR_PEDIDO} productos distintos.`,
      400,
    );
  }

  const productosVistos = new Set<string>();
  const itemsNormalizados: ItemSolicitudPedido[] = [];

  for (const item of entrada.items) {
    const productoId = item.productoId.trim();
    if (
      !productoId ||
      !Number.isInteger(item.cantidad) ||
      item.cantidad <= 0 ||
      item.cantidad > MAXIMO_UNIDADES_POR_ITEM
    ) {
      throw new ErrorAplicacion(
        `Cada ítem debe tener productoId válido y cantidad entera entre 1 y ${MAXIMO_UNIDADES_POR_ITEM}.`,
        400,
      );
    }
    if (productosVistos.has(productoId)) {
      throw new ErrorAplicacion('No se permiten productos duplicados en el mismo pedido.', 400);
    }
    productosVistos.add(productoId);
    itemsNormalizados.push({ productoId, cantidad: item.cantidad });
  }

  const itemsOrdenadosParaBloqueo = [...itemsNormalizados].sort((a, b) =>
    a.productoId.localeCompare(b.productoId),
  );

  return {
    cooperativaId,
    itemsNormalizados,
    itemsOrdenadosParaBloqueo,
  };
}

/**
 * Crea un pedido de forma atómica validando cooperativa, unicidad/límites de ítems, precio de servidor
 * y bloqueo de stock con orden determinista (`SELECT ... FOR UPDATE`).
 */
export async function crearPedido(entrada: EntradaCrearPedido): Promise<PedidoDetallado> {
  const { cooperativaId, itemsNormalizados, itemsOrdenadosParaBloqueo } =
    prepararSolicitudPedidoValidada(entrada);

  return ejecutarEnTransaccion<PedidoDetallado>(async (cliente) => {
    const consultaCoop = await cliente.query<{ id: string; activa: boolean | number }>(
      'SELECT id, activa FROM cooperativas WHERE id = ?',
      [cooperativaId],
    );
    const cooperativa = consultaCoop.rows[0];
    if (!cooperativa || !cooperativa.activa) {
      throw new ErrorAplicacion('Cooperativa no encontrada o inactiva.', 404);
    }

    let totalEnCentavos = 0;
    const infoPorProducto = new Map<
      string,
      { precioUnitario: number; nombre?: string; unidad?: string }
    >();

    for (const item of itemsOrdenadosParaBloqueo) {
      const productoId = item.productoId;
      const consultaProducto = await cliente.query<ProductoBloqueado>(
        `SELECT id, nombre, unidad, cooperativa_id AS "cooperativaId",
                precio_unitario AS "precioUnitario", stock, activo
         FROM productos
         WHERE id = ?
         FOR UPDATE`,
        [productoId],
      );

      const producto = consultaProducto.rows[0];
      if (!producto || (producto.activo !== undefined && !producto.activo)) {
        throw new ErrorAplicacion(`Producto no encontrado: ${productoId}.`, 404);
      }
      if (producto.cooperativaId !== cooperativa.id) {
        throw new ErrorAplicacion(
          'Todos los productos deben pertenecer a la cooperativa indicada.',
          400,
        );
      }
      const stockDisponible = Number(producto.stock);
      if (stockDisponible < item.cantidad) {
        throw new ErrorAplicacion(`Stock insuficiente para el producto ${producto.id}.`, 409);
      }

      await cliente.query('UPDATE productos SET stock = stock - ? WHERE id = ?', [
        item.cantidad,
        producto.id,
      ]);

      const precioVerificadoServidor = desdeCentavos(aCentavos(producto.precioUnitario));
      infoPorProducto.set(producto.id, {
        precioUnitario: precioVerificadoServidor,
        ...(producto.nombre ? { nombre: producto.nombre } : {}),
        ...(producto.unidad ? { unidad: producto.unidad } : {}),
      });
      totalEnCentavos += aCentavos(precioVerificadoServidor) * item.cantidad;
    }

    const totalPedido = desdeCentavos(totalEnCentavos);
    const nuevoPedidoId = randomUUID();

    await cliente.query(
      `INSERT INTO pedidos (id, comprador_id, cooperativa_id, estado, total)
       VALUES (?, ?, ?, 'pendiente', ?)`,
      [nuevoPedidoId, entrada.compradorId, cooperativa.id, totalPedido],
    );

    const consultaPedido = await cliente.query<Pedido>(
      `SELECT ${COLUMNAS_PEDIDO}
       FROM pedidos
       WHERE id = ?`,
      [nuevoPedidoId],
    );

    const filaPedidoCreado = consultaPedido.rows[0];
    if (!filaPedidoCreado) {
      throw new ErrorAplicacion('No se pudo crear el pedido.', 500);
    }
    const pedidoCreado = normalizarCabeceraPedido(filaPedidoCreado);

    const itemsCreados: ItemPedidoDetalle[] = [];
    for (const item of itemsNormalizados) {
      const productoId = item.productoId;
      const info = infoPorProducto.get(productoId);
      if (!info) {
        throw new ErrorAplicacion('Error interno al calcular precio de ítem.', 500);
      }

      const nuevoItemId = randomUUID();
      await cliente.query(
        `INSERT INTO items_pedido (id, pedido_id, producto_id, cantidad, precio_unitario)
         VALUES (?, ?, ?, ?, ?)`,
        [nuevoItemId, pedidoCreado.id, productoId, item.cantidad, info.precioUnitario],
      );

      itemsCreados.push({
        id: nuevoItemId,
        productoId,
        ...(info.nombre ? { nombreProducto: info.nombre } : {}),
        ...(info.unidad ? { unidad: info.unidad } : {}),
        cantidad: item.cantidad,
        precioUnitario: info.precioUnitario,
        subtotal: calcularSubtotalMonetario(info.precioUnitario, item.cantidad),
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
  const idLimpio = pedidoId.trim();
  if (!idLimpio) {
    throw new ErrorAplicacion('El identificador del pedido es obligatorio.', 400);
  }

  return ejecutarEnTransaccion<Pedido>(async (cliente) => {
    const consultaActual = await cliente.query<Pedido>(
      `SELECT ${COLUMNAS_PEDIDO}
       FROM pedidos
       WHERE id = ?
       FOR UPDATE`,
      [idLimpio],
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
         WHERE pedido_id = ?
         ORDER BY producto_id ASC`,
        [pedidoActual.id],
      );

      for (const item of consultaItems.rows) {
        await cliente.query('UPDATE productos SET stock = stock + ? WHERE id = ?', [
          Number(item.cantidad),
          item.productoId,
        ]);
      }
    }

    await cliente.query(
      `UPDATE pedidos
       SET estado = ?,
           actualizado_en = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [nuevoEstado, pedidoActual.id],
    );

    const actualizacion = await cliente.query<Pedido>(
      `SELECT ${COLUMNAS_PEDIDO}
       FROM pedidos
       WHERE id = ?`,
      [pedidoActual.id],
    );

    const pedidoActualizado = actualizacion.rows[0];
    if (!pedidoActualizado) {
      throw new ErrorAplicacion('No se pudo actualizar el estado del pedido.', 500);
    }

    return normalizarCabeceraPedido(pedidoActualizado);
  });
}

function formatearClaveMesUtc(fechaRaw: Date | string): string {
  const fecha = fechaRaw instanceof Date ? fechaRaw : new Date(String(fechaRaw));
  if (Number.isNaN(fecha.getTime())) {
    return String(fechaRaw).slice(0, 7);
  }
  const anio = fecha.getUTCFullYear();
  const mes = String(fecha.getUTCMonth() + 1).padStart(2, '0');
  return `${anio}-${mes}`;
}

/**
 * Calcula métricas consolidadas de ventas (total acumulado, ventas por producto y evolución mensual)
 * para el Panel de Cooperativa excluyendo pedidos cancelados.
 */
export async function obtenerResumenVentasCooperativa(
  usuario: UsuarioAutenticado,
  cooperativaIdExplicito?: string,
): Promise<ResumenVentasCooperativa> {
  const cooperativaId =
    usuario.rol === 'administrador' && cooperativaIdExplicito?.trim()
      ? cooperativaIdExplicito.trim()
      : usuario.cooperativaId;

  if (!cooperativaId) {
    throw new ErrorAplicacion('El usuario no pertenece a una cooperativa autorizada.', 403);
  }

  const consultaCoop = await consultar<{ id: string; nombre: string; region: string }>(
    'SELECT id, nombre, region FROM cooperativas WHERE id = ?',
    [cooperativaId],
  );
  const cooperativa = consultaCoop.rows[0];
  if (!cooperativa) {
    throw new ErrorAplicacion('Cooperativa no encontrada.', 404);
  }

  const consultaPedidosValidos = await consultar<{
    id: string;
    total: number | string;
    creadoEn: Date | string;
  }>(
    `SELECT id, total, creado_en AS "creadoEn"
     FROM pedidos
     WHERE cooperativa_id = ? AND estado <> 'cancelado'
     ORDER BY creado_en DESC`,
    [cooperativaId],
  );

  let totalAcumuladoCentavos = 0;
  const agrupadoPorMes = new Map<string, { pedidos: number; centavos: number }>();

  for (const ped of consultaPedidosValidos.rows) {
    const centavos = aCentavos(ped.total);
    totalAcumuladoCentavos += centavos;
    const claveMes = formatearClaveMesUtc(ped.creadoEn);
    const actualMes = agrupadoPorMes.get(claveMes);
    if (actualMes) {
      actualMes.pedidos += 1;
      actualMes.centavos += centavos;
    } else {
      agrupadoPorMes.set(claveMes, { pedidos: 1, centavos });
    }
  }

  const consultaPorProducto = await consultar<{
    productoId: string;
    nombre: string;
    unidades: number | string;
    total: number | string;
  }>(
    `SELECT pr.id AS "productoId",
            pr.nombre AS "nombre",
            SUM(ip.cantidad) AS "unidades",
            SUM(ip.cantidad * ip.precio_unitario) AS "total"
     FROM items_pedido ip
     INNER JOIN pedidos p ON p.id = ip.pedido_id
     INNER JOIN productos pr ON pr.id = ip.producto_id
     WHERE p.cooperativa_id = ? AND p.estado <> 'cancelado'
     GROUP BY pr.id, pr.nombre
     ORDER BY total DESC, pr.nombre ASC`,
    [cooperativaId],
  );

  const ventasPorProducto: VentaPorProducto[] = consultaPorProducto.rows.map((fila) => ({
    productoId: fila.productoId,
    nombre: fila.nombre,
    unidades: Number(fila.unidades),
    total: desdeCentavos(aCentavos(fila.total)),
  }));

  const ventasPorMes: VentaPorMes[] = [...agrupadoPorMes.entries()]
    .sort(([mesA], [mesB]) => mesB.localeCompare(mesA))
    .map(([mes, datos]) => ({
      mes,
      pedidos: datos.pedidos,
      total: desdeCentavos(datos.centavos),
    }));

  return {
    cooperativa,
    totalVendidoAcumulado: desdeCentavos(totalAcumuladoCentavos),
    pedidosContabilizados: consultaPedidosValidos.rows.length,
    ventasPorProducto,
    ventasPorMes,
  };
}
