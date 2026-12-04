import type { Producto } from '../types/dominio';
import { solicitarJson, type OpcionesSolicitud } from './httpCliente';

interface RespuestaListaProductos {
  readonly productos: readonly Producto[];
}

interface RespuestaProducto {
  readonly producto: Producto;
}

const URL_BASE_DEFECTO = '/api';

/**
 * Obtiene el catálogo de productos disponibles desde la API.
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
