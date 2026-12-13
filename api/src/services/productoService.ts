import { randomUUID } from 'node:crypto';
import { consultar, ejecutarEnTransaccion } from '../config/db.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import type { Producto, UsuarioAutenticado } from '../types/dominio.js';
import { redondearMoneda } from '../utils/moneda.js';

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

export interface ProductoBusquedaCooperativa extends ProductoCatalogo {
  readonly descripcion: string;
  readonly unidad: string;
  readonly cooperativaNombre: string;
  readonly cooperativaRegion: string;
  readonly enStock: boolean;
}

export interface ResumenCooperativaBusqueda {
  readonly cooperativaId: string;
  readonly cooperativaNombre: string;
  readonly cooperativaRegion: string;
  readonly totalCoincidencias: number;
  readonly disponiblesEnStock: number;
}

export interface FiltrosBusquedaProductos {
  readonly textoBusqueda?: string;
  readonly cooperativaId?: string;
  readonly soloConStock?: boolean;
  readonly pagina?: number;
}

export interface ResultadoBusquedaProductos {
  readonly productos: readonly ProductoBusquedaCooperativa[];
  readonly cooperativasConProducto: readonly ResumenCooperativaBusqueda[];
  readonly paginacion: {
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

function escaparPatronLike(texto: string): string {
  return texto.replace(/!/g, '!!').replace(/%/g, '!%').replace(/_/g, '!_');
}

function normalizarVocalesSinTilde(texto: string): string {
  return texto
    .toLowerCase()
    .replace(/[áÁ]/g, 'a')
    .replace(/[éÉ]/g, 'e')
    .replace(/[íÍ]/g, 'i')
    .replace(/[óÓ]/g, 'o')
    .replace(/[úÚüÜ]/g, 'u');
}

function expresionColumnaSinTildes(columna: 'p.nombre' | 'p.descripcion'): string {
  const pares: readonly (readonly [string, string])[] = [
    ['á', 'a'],
    ['Á', 'a'],
    ['é', 'e'],
    ['É', 'e'],
    ['í', 'i'],
    ['Í', 'i'],
    ['ó', 'o'],
    ['Ó', 'o'],
    ['ú', 'u'],
    ['Ú', 'u'],
    ['ü', 'u'],
    ['Ü', 'u'],
  ];

  return pares.reduce(
    (expr, [origen, destino]) => `REPLACE(${expr}, '${origen}', '${destino}')`,
    `LOWER(${columna})`,
  );
}

interface FilaBusquedaProductoSql {
  readonly id: string;
  readonly nombre: string;
  readonly descripcion: string;
  readonly precio: number | string;
  readonly stock: number | string;
  readonly unidad: string;
  readonly cooperativaId: string;
  readonly cooperativaNombre: string;
  readonly cooperativaRegion: string;
}

interface FilaResumenCooperativaSql {
  readonly cooperativaId: string;
  readonly cooperativaNombre: string;
  readonly cooperativaRegion: string;
  readonly totalCoincidencias: number | string;
  readonly disponiblesEnStock: number | string;
}

/**
 * Busca productos activos a través de todas las cooperativas (o una cooperativa específica),
 * permitiendo filtrar por disponibilidad de stock e informando qué cooperativas lo comercializan.
 */
export async function buscarProductosEnCooperativas(
  filtros: FiltrosBusquedaProductos = {},
): Promise<ResultadoBusquedaProductos> {
  const textoLimpio = (filtros.textoBusqueda ?? '').trim();
  if (textoLimpio.length > 100) {
    throw new ErrorAplicacion('El texto de búsqueda no puede superar los 100 caracteres.', 400);
  }

  const pagina = filtros.pagina ?? 1;
  if (!Number.isSafeInteger(pagina) || pagina < 1) {
    throw new ErrorAplicacion(
      'El parámetro pagina debe ser un entero positivo mayor o igual a 1.',
      400,
    );
  }

  let coopLimpia: string | undefined;
  if (filtros.cooperativaId !== undefined && filtros.cooperativaId.trim() !== '') {
    coopLimpia = filtros.cooperativaId.trim().toLowerCase();
    if (!PATRON_UUID.test(coopLimpia)) {
      throw new ErrorAplicacion(
        'El filtro cooperativaId debe tener formato UUID válido.',
        400,
      );
    }
  }

  const condicionesBase: string[] = ['p.activo = TRUE', 'c.activa = TRUE'];
  const parametrosBase: unknown[] = [];

  if (textoLimpio) {
    const patron = `%${escaparPatronLike(normalizarVocalesSinTilde(textoLimpio))}%`;
    const nombreNormalizadoSql = expresionColumnaSinTildes('p.nombre');
    const descripcionNormalizadaSql = expresionColumnaSinTildes('p.descripcion');
    condicionesBase.push(
      `(${nombreNormalizadoSql} LIKE ? ESCAPE '!' OR ${descripcionNormalizadaSql} LIKE ? ESCAPE '!')`,
    );
    parametrosBase.push(patron, patron);
  }

  if (filtros.soloConStock) {
    condicionesBase.push('p.stock > 0');
  }

  // El resumen por cooperativa se calcula sobre el término y filtro de stock para mostrar todas las cooperativas que lo tienen.
  const whereResumen = `WHERE ${condicionesBase.join(' AND ')}`;
  const resumenSql = await consultar<FilaResumenCooperativaSql>(
    `SELECT c.id AS "cooperativaId",
            c.nombre AS "cooperativaNombre",
            c.region AS "cooperativaRegion",
            COUNT(*) AS "totalCoincidencias",
            SUM(CASE WHEN p.stock > 0 THEN 1 ELSE 0 END) AS "disponiblesEnStock"
     FROM productos p
     INNER JOIN cooperativas c ON c.id = p.cooperativa_id
     ${whereResumen}
     GROUP BY c.id, c.nombre, c.region
     ORDER BY SUM(CASE WHEN p.stock > 0 THEN 1 ELSE 0 END) DESC, c.nombre ASC`,
    parametrosBase,
  );

  const condicionesProductos = [...condicionesBase];
  const parametrosProductos = [...parametrosBase];
  if (coopLimpia) {
    condicionesProductos.push('p.cooperativa_id = ?');
    parametrosProductos.push(coopLimpia);
  }

  const whereProductos = `WHERE ${condicionesProductos.join(' AND ')}`;
  const desplazamiento = (pagina - 1) * LIMITE_PRODUCTOS_POR_PAGINA;
  const limiteConSondeo = LIMITE_PRODUCTOS_POR_PAGINA + 1;

  const resultadoProductos = await consultar<FilaBusquedaProductoSql>(
    `SELECT p.id,
            p.nombre,
            p.descripcion,
            p.precio_unitario AS precio,
            p.stock,
            p.unidad,
            p.cooperativa_id AS "cooperativaId",
            c.nombre AS "cooperativaNombre",
            c.region AS "cooperativaRegion"
     FROM productos p
     INNER JOIN cooperativas c ON c.id = p.cooperativa_id
     ${whereProductos}
     ORDER BY (CASE WHEN p.stock > 0 THEN 0 ELSE 1 END) ASC, p.nombre ASC, c.nombre ASC
     LIMIT ? OFFSET ?`,
    [...parametrosProductos, limiteConSondeo, desplazamiento],
  );

  const haySiguiente = resultadoProductos.rows.length > LIMITE_PRODUCTOS_POR_PAGINA;
  const productosMapeados: ProductoBusquedaCooperativa[] = resultadoProductos.rows
    .slice(0, LIMITE_PRODUCTOS_POR_PAGINA)
    .map((fila) => {
      const stockNum = Number(fila.stock);
      return {
        id: fila.id,
        nombre: fila.nombre,
        descripcion: fila.descripcion,
        precio: redondearMoneda(fila.precio),
        stock: stockNum,
        unidad: fila.unidad,
        cooperativaId: fila.cooperativaId,
        cooperativaNombre: fila.cooperativaNombre,
        cooperativaRegion: fila.cooperativaRegion,
        enStock: stockNum > 0,
      };
    });

  const cooperativasConProducto: ResumenCooperativaBusqueda[] = resumenSql.rows.map((fila) => ({
    cooperativaId: fila.cooperativaId,
    cooperativaNombre: fila.cooperativaNombre,
    cooperativaRegion: fila.cooperativaRegion,
    totalCoincidencias: Number(fila.totalCoincidencias),
    disponiblesEnStock: Number(fila.disponiblesEnStock),
  }));

  return {
    productos: productosMapeados,
    cooperativasConProducto,
    paginacion: {
      pagina,
      porPagina: LIMITE_PRODUCTOS_POR_PAGINA,
      cantidad: productosMapeados.length,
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
