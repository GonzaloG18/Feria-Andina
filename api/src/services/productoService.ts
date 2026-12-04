import { consultar } from '../config/db.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import type { Producto } from '../types/dominio.js';

export const LIMITE_PRODUCTOS_POR_PAGINA = 20;

export interface ProductoCatalogo {
  readonly id: number | string;
  readonly nombre: string;
  readonly precio: number;
  readonly stock: number;
  readonly cooperativa_id: number;
}

export interface ResultadoCatalogoProductos {
  readonly productos: readonly ProductoCatalogo[];
  readonly paginacion: {
    readonly cooperativaId: number;
    readonly pagina: number;
    readonly porPagina: number;
    readonly cantidad: number;
  };
}

export interface EntradaCrearProducto {
  readonly cooperativaId: string;
  readonly nombre: string;
  readonly descripcion: string;
  readonly precioUnitario: number;
  readonly stock: number;
  readonly unidad: string;
}

const COLUMNAS_PRODUCTO_DETALLE = `
  id,
  cooperativa_id AS "cooperativaId",
  nombre,
  descripcion,
  precio_unitario AS "precioUnitario",
  stock,
  unidad
`;

/**
 * Consulta paginada de productos por cooperativa (20 por página) seleccionando únicamente
 * las columnas requeridas por el frontend (`id`, `nombre`, `precio`, `stock`, `cooperativa_id`)
 * mediante consulta SQL parametrizada. La columna real del modelo es `precio_unitario`
 * y se expone con el alias `precio` que espera el contrato del endpoint.
 *
 * @param cooperativaId Identificador entero positivo de la cooperativa.
 * @param pagina Número de página entero positivo (por defecto 1).
 */
export async function listarProductosPorCooperativa(
  cooperativaId: number,
  pagina = 1,
): Promise<ResultadoCatalogoProductos> {
  if (!Number.isSafeInteger(cooperativaId) || cooperativaId < 1) {
    throw new ErrorAplicacion(
      'El parámetro cooperativaId es obligatorio y debe ser un entero positivo.',
      400,
    );
  }
  if (!Number.isSafeInteger(pagina) || pagina < 1) {
    throw new ErrorAplicacion(
      'El parámetro pagina debe ser un entero positivo mayor o igual a 1.',
      400,
    );
  }

  const desplazamiento = (pagina - 1) * LIMITE_PRODUCTOS_POR_PAGINA;

  const resultado = await consultar<ProductoCatalogo>(
    `SELECT id, nombre, precio_unitario AS precio, stock, cooperativa_id
     FROM productos
     WHERE cooperativa_id = $1
     ORDER BY id ASC
     LIMIT $2 OFFSET $3`,
    [cooperativaId, LIMITE_PRODUCTOS_POR_PAGINA, desplazamiento],
  );

  return {
    productos: resultado.rows,
    paginacion: {
      cooperativaId,
      pagina,
      porPagina: LIMITE_PRODUCTOS_POR_PAGINA,
      cantidad: resultado.rows.length,
    },
  };
}

/**
 * Obtiene un producto por su identificador único.
 */
export async function obtenerProductoPorId(productoId: string): Promise<Producto> {
  if (!productoId.trim()) {
    throw new ErrorAplicacion('El identificador del producto es obligatorio.', 400);
  }

  const resultado = await consultar<Producto>(
    `SELECT ${COLUMNAS_PRODUCTO_DETALLE}
     FROM productos
     WHERE id = $1`,
    [productoId],
  );

  const producto = resultado.rows[0];
  if (!producto) {
    throw new ErrorAplicacion('Producto no encontrado.', 404);
  }

  return producto;
}

/**
 * Crea un nuevo producto asociado a una cooperativa validando sus reglas de dominio.
 */
export async function crearProducto(entrada: EntradaCrearProducto): Promise<Producto> {
  if (!entrada.nombre.trim()) {
    throw new ErrorAplicacion('El nombre del producto es obligatorio.', 400);
  }
  if (!Number.isFinite(entrada.precioUnitario) || entrada.precioUnitario <= 0) {
    throw new ErrorAplicacion('El precio unitario debe ser mayor a cero.', 400);
  }
  if (!Number.isInteger(entrada.stock) || entrada.stock < 0) {
    throw new ErrorAplicacion('El stock debe ser un entero mayor o igual a cero.', 400);
  }
  if (!entrada.unidad.trim()) {
    throw new ErrorAplicacion('La unidad del producto es obligatoria.', 400);
  }

  const resultado = await consultar<Producto>(
    `INSERT INTO productos (cooperativa_id, nombre, descripcion, precio_unitario, stock, unidad)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING ${COLUMNAS_PRODUCTO_DETALLE}`,
    [
      entrada.cooperativaId,
      entrada.nombre.trim(),
      entrada.descripcion.trim(),
      entrada.precioUnitario,
      entrada.stock,
      entrada.unidad.trim(),
    ],
  );

  const productoCreado = resultado.rows[0];
  if (!productoCreado) {
    throw new ErrorAplicacion('No se pudo registrar el producto.', 500);
  }

  return productoCreado;
}
