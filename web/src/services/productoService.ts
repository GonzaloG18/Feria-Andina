import type { Producto, RespuestaCatalogoPaginado } from '../types/dominio';
import { solicitarJson, type OpcionesSolicitud } from './httpCliente';

interface RespuestaListaProductos {
  readonly productos: readonly Producto[];
}

interface RespuestaProducto {
  readonly producto: Producto;
}

const URL_BASE_DEFECTO = '/api';

/**
 * Obtiene el catálogo paginado de una cooperativa desde `GET /productos?cooperativaId=X&pagina=Y`.
 */
export async function obtenerCatalogoPaginado(
  cooperativaId: number,
  pagina: number = 1,
  urlBase: string = URL_BASE_DEFECTO,
  signal?: AbortSignal,
): Promise<RespuestaCatalogoPaginado> {
  const parametros = new URLSearchParams({
    cooperativaId: String(cooperativaId),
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
