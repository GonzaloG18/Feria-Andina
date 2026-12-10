import type { EstadoPedido, Pedido, ResumenVentasCooperativa } from '../types/dominio';
import { solicitarJson, type OpcionesSolicitud } from './httpCliente';

export interface ItemSolicitudPedido {
  readonly productoId: string;
  readonly cantidad: number;
}

export interface SolicitudCrearPedido {
  readonly cooperativaId: string;
  readonly items: readonly ItemSolicitudPedido[];
}

interface RespuestaListaPedidos {
  readonly pedidos: readonly Pedido[];
}

interface RespuestaPedido {
  readonly pedido: Pedido;
}

interface RespuestaResumenVentas {
  readonly resumen: ResumenVentasCooperativa;
}

const URL_BASE_DEFECTO = '/api';

/**
 * Obtiene el listado de pedidos del usuario autenticado.
 */
export async function listarPedidos(
  tokenBearer: string,
  urlBase: string = URL_BASE_DEFECTO,
  signal?: AbortSignal,
): Promise<readonly Pedido[]> {
  const opciones: OpcionesSolicitud = {
    tokenBearer,
    ...(signal ? { signal } : {}),
  };
  const respuesta = await solicitarJson<RespuestaListaPedidos>(`${urlBase}/pedidos`, opciones);
  return respuesta.pedidos;
}

/**
 * Obtiene el detalle de un pedido específico por su identificador.
 */
export async function obtenerPedido(
  pedidoId: string,
  tokenBearer: string,
  urlBase: string = URL_BASE_DEFECTO,
  signal?: AbortSignal,
): Promise<Pedido> {
  const opciones: OpcionesSolicitud = {
    tokenBearer,
    ...(signal ? { signal } : {}),
  };
  const respuesta = await solicitarJson<RespuestaPedido>(
    `${urlBase}/pedidos/${encodeURIComponent(pedidoId)}`,
    opciones,
  );
  return respuesta.pedido;
}

/**
 * Registra un nuevo pedido para una cooperativa enviando los ítems seleccionados.
 */
export async function crearPedido(
  solicitud: SolicitudCrearPedido,
  tokenBearer: string,
  urlBase: string = URL_BASE_DEFECTO,
  signal?: AbortSignal,
): Promise<Pedido> {
  const opciones: OpcionesSolicitud = {
    metodo: 'POST',
    cuerpo: solicitud,
    tokenBearer,
    ...(signal ? { signal } : {}),
  };
  const respuesta = await solicitarJson<RespuestaPedido>(`${urlBase}/pedidos`, opciones);
  return respuesta.pedido;
}

/**
 * Actualiza el estado de un pedido existente mediante transición controlada.
 */
export async function actualizarEstadoPedido(
  pedidoId: string,
  estado: EstadoPedido,
  tokenBearer: string,
  urlBase: string = URL_BASE_DEFECTO,
  signal?: AbortSignal,
): Promise<Pedido> {
  const opciones: OpcionesSolicitud = {
    metodo: 'PATCH',
    cuerpo: { estado },
    tokenBearer,
    ...(signal ? { signal } : {}),
  };
  const respuesta = await solicitarJson<RespuestaPedido>(
    `${urlBase}/pedidos/${encodeURIComponent(pedidoId)}/estado`,
    opciones,
  );
  return respuesta.pedido;
}

/**
 * Obtiene el panel de métricas de ventas acumuladas, por producto y por mes para una cooperativa.
 */
export async function obtenerResumenVentas(
  tokenBearer: string,
  urlBase: string = URL_BASE_DEFECTO,
  signal?: AbortSignal,
): Promise<ResumenVentasCooperativa> {
  const opciones: OpcionesSolicitud = {
    tokenBearer,
    ...(signal ? { signal } : {}),
  };
  const respuesta = await solicitarJson<RespuestaResumenVentas>(
    `${urlBase}/pedidos/resumen-ventas`,
    opciones,
  );
  return respuesta.resumen;
}
