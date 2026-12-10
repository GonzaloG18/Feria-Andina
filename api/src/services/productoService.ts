import { randomUUID } from 'node:crypto';
import { consultar, ejecutarEnTransaccion } from '../config/db.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import type { Producto, UsuarioAutenticado } from '../types/dominio.js';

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

export interface EntradaActualizarProducto {
  readonly nombre?: string;
  readonly descripcion?: string;
  readonly precioUnitario?: number;
  readonly stock?: number;
  readonly ajusteStock?: number;
  readonly unidad?: string;
}

interface ProductoBloqueadoAbm extends Producto {
  readonly activo?: boolean | number;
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

function redondearMoneda(valor: number | string): number {
  return Math.round(Number(valor) * 100) / 100;
}

function normalizarProductoDetalle(fila: Producto): Producto {
  return {
    id: fila.id,
    cooperativaId: fila.cooperativaId,
    nombre: fila.nombre,
    descripcion: fila.descripcion,
    precioUnitario: redondearMoneda(fila.precioUnitario),
    stock: Number(fila.stock),
    unidad: fila.unidad,
  };
}

function normalizarProductoCatalogo(fila: ProductoCatalogo): ProductoCatalogo {
  return {
    id: fila.id,
    nombre: fila.nombre,
    precio: redondearMoneda(fila.precio),
    stock: Number(fila.stock),
    cooperativaId: fila.cooperativaId,
  };
}

/**
 * Consulta paginada de productos activos por cooperativa (20 por página) usando marcadores `?` de MySQL
 * y proyectando únicamente las columnas requeridas (`id`, `nombre`, `precio`, `stock`, `cooperativaId`).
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
     WHERE cooperativa_id = ? AND activo = TRUE
     ORDER BY nombre ASC, id ASC
     LIMIT ? OFFSET ?`,
    [idLimpio, limiteConSondeo, desplazamiento],
  );

  const haySiguiente = resultado.rows.length > LIMITE_PRODUCTOS_POR_PAGINA;
  const productosPagina = resultado.rows
    .slice(0, LIMITE_PRODUCTOS_POR_PAGINA)
    .map(normalizarProductoCatalogo);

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
 * Obtiene un producto activo por su identificador único.
 */
export async function obtenerProductoPorId(productoId: string): Promise<Producto> {
  if (!productoId.trim()) {
    throw new ErrorAplicacion('El identificador del producto es obligatorio.', 400);
  }

  const resultado = await consultar<Producto>(
    `SELECT ${COLUMNAS_PRODUCTO_DETALLE}
     FROM productos
     WHERE id = ? AND activo = TRUE`,
    [productoId.trim()],
  );

  const producto = resultado.rows[0];
  if (!producto) {
    throw new ErrorAplicacion('Producto no encontrado.', 404);
  }

  return normalizarProductoDetalle(producto);
}

/**
 * Crea un nuevo producto asociado a una cooperativa validando sus reglas de dominio.
 */
export async function crearProducto(entrada: EntradaCrearProducto): Promise<Producto> {
  const nombreLimpio = entrada.nombre.trim();
  if (!nombreLimpio || nombreLimpio.length > 150) {
    throw new ErrorAplicacion('El nombre del producto es obligatorio (máx. 150 caracteres).', 400);
  }
  if (!Number.isFinite(entrada.precioUnitario) || entrada.precioUnitario <= 0) {
    throw new ErrorAplicacion('El precio unitario debe ser mayor a cero.', 400);
  }
  if (!Number.isInteger(entrada.stock) || entrada.stock < 0) {
    throw new ErrorAplicacion('El stock debe ser un entero mayor o igual a cero.', 400);
  }
  const unidadLimpia = entrada.unidad.trim() || 'unidad';
  const precioRedondeado = redondearMoneda(entrada.precioUnitario);

  const nuevoId = randomUUID();
  await consultar(
    `INSERT INTO productos (id, cooperativa_id, nombre, descripcion, precio_unitario, stock, unidad, activo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      nuevoId,
      entrada.cooperativaId,
      nombreLimpio,
      entrada.descripcion.trim(),
      precioRedondeado,
      entrada.stock,
      unidadLimpia,
      true,
    ],
  );

  const resultado = await consultar<Producto>(
    `SELECT ${COLUMNAS_PRODUCTO_DETALLE}
     FROM productos
     WHERE id = ?`,
    [nuevoId],
  );

  const productoCreado = resultado.rows[0];
  if (!productoCreado) {
    throw new ErrorAplicacion('No se pudo registrar el producto.', 500);
  }

  return normalizarProductoDetalle(productoCreado);
}

/**
 * Actualiza stock o datos de un producto de la cooperativa autenticada bajo bloqueo `FOR UPDATE` (anti-IDOR).
 */
export async function actualizarProductoCooperativa(
  productoId: string,
  usuario: UsuarioAutenticado,
  cambios: EntradaActualizarProducto,
): Promise<Producto> {
  const idLimpio = productoId.trim();
  if (!idLimpio) {
    throw new ErrorAplicacion('El identificador del producto es obligatorio.', 400);
  }

  if (cambios.stock !== undefined && cambios.ajusteStock !== undefined) {
    throw new ErrorAplicacion('Indica stock absoluto o ajusteStock, no ambos a la vez.', 400);
  }

  return ejecutarEnTransaccion<Producto>(async (cliente) => {
    const consultaActual = await cliente.query<ProductoBloqueadoAbm>(
      `SELECT ${COLUMNAS_PRODUCTO_DETALLE}, activo
       FROM productos
       WHERE id = ?
       FOR UPDATE`,
      [idLimpio],
    );

    const actual = consultaActual.rows[0];
    if (!actual || (actual.activo !== undefined && !actual.activo)) {
      throw new ErrorAplicacion('Producto no encontrado.', 404);
    }

    if (usuario.rol !== 'administrador' && actual.cooperativaId !== usuario.cooperativaId) {
      throw new ErrorAplicacion(
        'No tienes permisos para modificar productos de otra cooperativa.',
        403,
      );
    }

    const nuevoNombre =
      cambios.nombre !== undefined ? cambios.nombre.trim() : actual.nombre;
    if (!nuevoNombre || nuevoNombre.length > 150) {
      throw new ErrorAplicacion('El nombre del producto no puede quedar vacío.', 400);
    }

    const nuevaDescripcion =
      cambios.descripcion !== undefined ? cambios.descripcion.trim() : actual.descripcion;

    const nuevoPrecio =
      cambios.precioUnitario !== undefined
        ? redondearMoneda(cambios.precioUnitario)
        : redondearMoneda(actual.precioUnitario);
    if (!Number.isFinite(nuevoPrecio) || nuevoPrecio <= 0) {
      throw new ErrorAplicacion('El precio unitario debe ser mayor a cero.', 400);
    }

    const nuevaUnidad =
      cambios.unidad !== undefined ? cambios.unidad.trim() || actual.unidad : actual.unidad;

    let nuevoStock = Number(actual.stock);
    if (cambios.stock !== undefined) {
      if (!Number.isInteger(cambios.stock) || cambios.stock < 0) {
        throw new ErrorAplicacion('El stock debe ser un entero mayor o igual a cero.', 400);
      }
      nuevoStock = cambios.stock;
    } else if (cambios.ajusteStock !== undefined) {
      if (!Number.isInteger(cambios.ajusteStock)) {
        throw new ErrorAplicacion('El ajuste de stock debe ser un número entero.', 400);
      }
      nuevoStock = Number(actual.stock) + cambios.ajusteStock;
      if (nuevoStock < 0) {
        throw new ErrorAplicacion('El stock resultante no puede ser menor a cero.', 409);
      }
    }

    await cliente.query(
      `UPDATE productos
       SET nombre = ?,
           descripcion = ?,
           precio_unitario = ?,
           stock = ?,
           unidad = ?,
           actualizado_en = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [nuevoNombre, nuevaDescripcion, nuevoPrecio, nuevoStock, nuevaUnidad, idLimpio],
    );

    const actualizado = await cliente.query<Producto>(
      `SELECT ${COLUMNAS_PRODUCTO_DETALLE}
       FROM productos
       WHERE id = ?`,
      [idLimpio],
    );

    const fila = actualizado.rows[0];
    if (!fila) {
      throw new ErrorAplicacion('No se pudo actualizar el producto.', 500);
    }

    return normalizarProductoDetalle(fila);
  });
}

/**
 * Desactiva de forma lógica (`activo = FALSE`) un producto perteneciente a la cooperativa autenticada,
 * preservando la integridad referencial con pedidos históricos y estadísticas de ventas.
 */
export async function eliminarProductoCooperativa(
  productoId: string,
  usuario: UsuarioAutenticado,
): Promise<void> {
  const idLimpio = productoId.trim();
  if (!idLimpio) {
    throw new ErrorAplicacion('El identificador del producto es obligatorio.', 400);
  }

  await ejecutarEnTransaccion<void>(async (cliente) => {
    const consultaActual = await cliente.query<ProductoBloqueadoAbm>(
      `SELECT id, cooperativa_id AS "cooperativaId", activo
       FROM productos
       WHERE id = ?
       FOR UPDATE`,
      [idLimpio],
    );

    const actual = consultaActual.rows[0];
    if (!actual || (actual.activo !== undefined && !actual.activo)) {
      throw new ErrorAplicacion('Producto no encontrado.', 404);
    }

    if (usuario.rol !== 'administrador' && actual.cooperativaId !== usuario.cooperativaId) {
      throw new ErrorAplicacion(
        'No tienes permisos para eliminar productos de otra cooperativa.',
        403,
      );
    }

    await cliente.query(
      `UPDATE productos
       SET activo = ?,
           stock = 0,
           actualizado_en = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [false, idLimpio],
    );
  });
}
