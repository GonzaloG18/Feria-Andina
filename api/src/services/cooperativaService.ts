import { consultar } from '../config/db.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import type { Cooperativa } from '../types/dominio.js';

export interface EntradaCrearCooperativa {
  readonly nombre: string;
  readonly region: string;
}

const COLUMNAS_COOPERATIVA = `
  id,
  nombre,
  region,
  activa
`;

/**
 * Lista todas las cooperativas activas ordenadas alfabéticamente por nombre.
 */
export async function listarCooperativasActivas(): Promise<readonly Cooperativa[]> {
  const resultado = await consultar<Cooperativa>(
    `SELECT ${COLUMNAS_COOPERATIVA}
     FROM cooperativas
     WHERE activa = $1
     ORDER BY nombre ASC`,
    [true],
  );

  return resultado.rows;
}

/**
 * Obtiene una cooperativa por su identificador único.
 */
export async function obtenerCooperativaPorId(cooperativaId: string): Promise<Cooperativa> {
  if (!cooperativaId.trim()) {
    throw new ErrorAplicacion('El identificador de la cooperativa es obligatorio.', 400);
  }

  const resultado = await consultar<Cooperativa>(
    `SELECT ${COLUMNAS_COOPERATIVA}
     FROM cooperativas
     WHERE id = $1`,
    [cooperativaId],
  );

  const cooperativa = resultado.rows[0];
  if (!cooperativa) {
    throw new ErrorAplicacion('Cooperativa no encontrada.', 404);
  }

  return cooperativa;
}

/**
 * Registra una nueva cooperativa activa validando nombre y región.
 */
export async function crearCooperativa(entrada: EntradaCrearCooperativa): Promise<Cooperativa> {
  if (!entrada.nombre.trim()) {
    throw new ErrorAplicacion('El nombre de la cooperativa es obligatorio.', 400);
  }
  if (!entrada.region.trim()) {
    throw new ErrorAplicacion('La región de la cooperativa es obligatoria.', 400);
  }

  const resultado = await consultar<Cooperativa>(
    `INSERT INTO cooperativas (nombre, region, activa)
     VALUES ($1, $2, $3)
     RETURNING ${COLUMNAS_COOPERATIVA}`,
    [entrada.nombre.trim(), entrada.region.trim(), true],
  );

  const cooperativaCreada = resultado.rows[0];
  if (!cooperativaCreada) {
    throw new ErrorAplicacion('No se pudo registrar la cooperativa.', 500);
  }

  return cooperativaCreada;
}
