import { consultar } from '../config/db.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import type { Producto } from '../types/dominio.js';

export interface EntradaCrearProducto {
  readonly cooperativaId: string;
  readonly nombre: string;
  readonly descripcion: string;
  readonly precioUnitario: number;
  readonly stock: number;
  readonly unidad: string;
}

const COLUMNAS_PRODUCTO = `
  id,
  cooperativa_id AS "cooperativaId",
  nombre,
  descripcion,
  precio_unitario AS "precioUnitario",
  stock,
  unidad
`;

/**
 * Lista los productos disponibles con stock positivo ordenados alfabéticamente.
 */
export async function listarProductosDisponibles(): Promise<readonly Producto[]> {
  const resultado = await consultar<Producto>(
    `SELECT ${COLUMNAS_PRODUCTO}
     FROM productos
     WHERE stock > $1
     ORDER BY nombre ASC`,
    [0],
  );

  return resultado.rows;
}

/**
 * Obtiene un producto por su identificador único.
 */
export async function obtenerProductoPorId(productoId: string): Promise<Producto> {
  if (!productoId.trim()) {
    throw new ErrorAplicacion('El identificador del producto es obligatorio.', 400);
  }

  const resultado = await consultar<Producto>(
    `SELECT ${COLUMNAS_PRODUCTO}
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
     RETURNING ${COLUMNAS_PRODUCTO}`,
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
