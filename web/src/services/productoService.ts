import type {
  Producto,
  RespuestaBusquedaProductos,
  RespuestaCatalogoPaginado,
} from '../types/dominio';
import { solicitarJson, type OpcionesSolicitud } from './httpCliente';

interface RespuestaListaProductos {
  readonly productos: readonly Producto[];
}

interface RespuestaProducto {
  readonly producto: Producto;
}

export interface SolicitudCrearProducto {
  readonly nombre: string;
  readonly precioUnitario: number;
  readonly stock: number;
  readonly descripcion?: string;
  readonly unidad?: string;
}

export interface SolicitudActualizarProducto {
  readonly nombre?: string;
  readonly precioUnitario?: number;
  readonly stock?: number;
  readonly ajusteStock?: number;
  readonly descripcion?: string;
  readonly unidad?: string;
}

export interface ParametrosBuscarProductos {
  readonly texto?: string;
  readonly cooperativaId?: string;
  readonly soloConStock?: boolean;
  readonly pagina?: number;
}

const URL_BASE_DEFECTO = '/api';

/**
 * Busca productos por texto, cooperativa y disponibilidad de stock (`GET /productos/buscar`).
 */
export async function buscarProductosGlobal(
  filtros: ParametrosBuscarProductos,
  urlBase: string = URL_BASE_DEFECTO,
  signal?: AbortSignal,
): Promise<RespuestaBusquedaProductos> {
  const parametros = new URLSearchParams();
  if (filtros.texto && filtros.texto.trim()) {
    parametros.set('q', filtros.texto.trim());
  }
  if (filtros.cooperativaId && filtros.cooperativaId.trim()) {
    parametros.set('cooperativaId', filtros.cooperativaId.trim());
  }
  if (filtros.soloConStock) {
    parametros.set('soloConStock', 'true');
  }
  parametros.set('pagina', String(filtros.pagina ?? 1));

  const opciones: OpcionesSolicitud = signal ? { signal } : {};
  return solicitarJson<RespuestaBusquedaProductos>(
    `${urlBase}/productos/buscar?${parametros.toString()}`,
    opciones,
  );
}

/**
 * Obtiene el catálogo paginado de una cooperativa desde `GET /productos?cooperativaId=<uuid>&pagina=<n>`.
 */
export async function obtenerCatalogoPaginado(
  cooperativaId: string,
  pagina: number = 1,
  urlBase: string = URL_BASE_DEFECTO,
  signal?: AbortSignal,
): Promise<RespuestaCatalogoPaginado> {
  const parametros = new URLSearchParams({
    cooperativaId,
    pagina: String(pagina),
  });
  const opciones: OpcionesSolicitud = signal ? { signal } : {};
  return solicitarJson<RespuestaCatalogoPaginado>(
    `${urlBase}/productos?${parametros.toString()}`,
    opciones,
  );
}

/**
 * Obtiene el catálogo general de productos disponibles desde la API.
 */
export async function listarProductos(
  urlBase: string = URL_BASE_DEFECTO,
  signal?: AbortSignal,
): Promise<readonly Producto[]> {
  const opciones: OpcionesSolicitud = signal ? { signal } : {};
  const respuesta = await solicitarJson<RespuestaListaProductos>(`${urlBase}/productos`, opciones);
  return respuesta.productos;
}

/**
 * Obtiene el detalle de un producto específico por su identificador.
 */
export async function obtenerProducto(
  productoId: string,
  urlBase: string = URL_BASE_DEFECTO,
  signal?: AbortSignal,
): Promise<Producto> {
  const opciones: OpcionesSolicitud = signal ? { signal } : {};
  const respuesta = await solicitarJson<RespuestaProducto>(
    `${urlBase}/productos/${encodeURIComponent(productoId)}`,
    opciones,
  );
  return respuesta.producto;
}

/**
 * Publica un nuevo producto en la cooperativa autenticada (`POST /productos`).
 */
export async function publicarProductoCooperativa(
  solicitud: SolicitudCrearProducto,
  tokenBearer: string,
  urlBase: string = URL_BASE_DEFECTO,
): Promise<Producto> {
  const respuesta = await solicitarJson<RespuestaProducto>(`${urlBase}/productos`, {
    metodo: 'POST',
    cuerpo: solicitud,
    tokenBearer,
  });
  return respuesta.producto;
}

/**
 * Ajusta el stock o actualiza un producto de la cooperativa autenticada (`PATCH /productos/:id`).
 */
export async function actualizarProductoCooperativa(
  productoId: string,
  cambios: SolicitudActualizarProducto,
  tokenBearer: string,
  urlBase: string = URL_BASE_DEFECTO,
): Promise<Producto> {
  const respuesta = await solicitarJson<RespuestaProducto>(
    `${urlBase}/productos/${encodeURIComponent(productoId)}`,
    {
      metodo: 'PATCH',
      cuerpo: cambios,
      tokenBearer,
    },
  );
  return respuesta.producto;
}

/**
 * Desactiva lógicamente un producto de la cooperativa autenticada (`DELETE /productos/:id`).
 */
export async function eliminarProductoCooperativa(
  productoId: string,
  tokenBearer: string,
  urlBase: string = URL_BASE_DEFECTO,
): Promise<void> {
  await solicitarJson<{ eliminado: boolean; id: string }>(
    `${urlBase}/productos/${encodeURIComponent(productoId)}`,
    {
      metodo: 'DELETE',
      tokenBearer,
    },
  );
}
