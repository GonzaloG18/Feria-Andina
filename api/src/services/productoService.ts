import { consultar } from '../config/db.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import type { Producto } from '../types/dominio.js';

export const LIMITE_PRODUCTOS_POR_PAGINA = 20;

const PATRON_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface ProductoCatalogo {
  readonly id: string;
  readonly nombre: string;
  readonly precio: number;
  readonly stock: number;
  readonly cooperativaId: string;
}

export interface ResultadoCatalogoProductos {
  readonly productos: readonly ProductoCatalogo[];
  readonly paginacion: {
    readonly cooperativaId: string;
    readonly pagina: number;
    readonly porPagina: number;
    readonly cantidad: number;
    readonly haySiguiente: boolean;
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
 * Consulta paginada de productos por cooperativa (20 por página) proyectando las columnas
 * requeridas en camelCase (`id`, `nombre`, `precio`, `stock`, `cooperativaId`) y pidiendo
 * `LIMITE + 1` filas para determinar con exactitud si existe una página siguiente (`haySiguiente`).
 *
 * @param cooperativaId Identificador UUID de la cooperativa.
 * @param pagina Número de página entero positivo (por defecto 1).
 */
export async function listarProductosPorCooperativa(
  cooperativaId: string,
  pagina = 1,
): Promise<ResultadoCatalogoProductos> {
  const idLimpio = cooperativaId.trim().toLowerCase();
  if (!PATRON_UUID.test(idLimpio)) {
    throw new ErrorAplicacion(
      'El parámetro cooperativaId es obligatorio y debe tener formato UUID válido.',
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
  const limiteConSondeo = LIMITE_PRODUCTOS_POR_PAGINA + 1;

  const resultado = await consultar<ProductoCatalogo>(
    `SELECT id, nombre, precio_unitario AS precio, stock, cooperativa_id AS "cooperativaId"
     FROM productos
     WHERE cooperativa_id = $1
     ORDER BY id ASC
     LIMIT $2 OFFSET $3`,
    [idLimpio, limiteConSondeo, desplazamiento],
  );

  const haySiguiente = resultado.rows.length > LIMITE_PRODUCTOS_POR_PAGINA;
  const productosPagina = resultado.rows.slice(0, LIMITE_PRODUCTOS_POR_PAGINA);

  return {
    productos: productosPagina,
    paginacion: {
      cooperativaId: idLimpio,
      pagina,
      porPagina: LIMITE_PRODUCTOS_POR_PAGINA,
      cantidad: productosPagina.length,
      haySiguiente,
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
