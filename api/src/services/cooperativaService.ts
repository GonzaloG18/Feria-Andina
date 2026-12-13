import { randomUUID } from 'node:crypto';
import { consultar } from '../config/db.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import type { Cooperativa } from '../types/dominio.js';

export interface EntradaCrearCooperativa {
  readonly nombre: string;
  readonly region: string;
}

interface FilaCooperativaSql {
  readonly id: string;
  readonly nombre: string;
  readonly region: string;
  readonly activa: boolean | number;
}

const COLUMNAS_COOPERATIVA = `
  id,
  nombre,
  region,
  activa
`;

function normalizarCooperativa(fila: FilaCooperativaSql): Cooperativa {
  return {
    id: fila.id,
    nombre: fila.nombre,
    region: fila.region,
    activa: Boolean(fila.activa),
  };
}

/**
 * Lista todas las cooperativas activas ordenadas alfabéticamente por nombre.
 */
export async function listarCooperativasActivas(): Promise<readonly Cooperativa[]> {
  const resultado = await consultar<FilaCooperativaSql>(
    `SELECT ${COLUMNAS_COOPERATIVA}
     FROM cooperativas
     WHERE activa = ?
     ORDER BY nombre ASC`,
    [true],
  );

  return resultado.rows.map(normalizarCooperativa);
}

/**
 * Obtiene una cooperativa por su identificador único.
 */
export async function obtenerCooperativaPorId(cooperativaId: string): Promise<Cooperativa> {
  if (!cooperativaId.trim()) {
    throw new ErrorAplicacion('El identificador de la cooperativa es obligatorio.', 400);
  }

  const resultado = await consultar<FilaCooperativaSql>(
    `SELECT ${COLUMNAS_COOPERATIVA}
     FROM cooperativas
     WHERE id = ?`,
    [cooperativaId.trim()],
  );

  const cooperativa = resultado.rows[0];
  if (!cooperativa) {
    throw new ErrorAplicacion('Cooperativa no encontrada.', 404);
  }

  return normalizarCooperativa(cooperativa);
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

  const nuevoId = randomUUID();
  await consultar(
    `INSERT INTO cooperativas (id, nombre, region, activa)
     VALUES (?, ?, ?, ?)`,
    [nuevoId, entrada.nombre.trim(), entrada.region.trim(), true],
  );

  const resultado = await consultar<FilaCooperativaSql>(
    `SELECT ${COLUMNAS_COOPERATIVA}
     FROM cooperativas
     WHERE id = ?`,
    [nuevoId],
  );

  const cooperativaCreada = resultado.rows[0];
  if (!cooperativaCreada) {
    throw new ErrorAplicacion('No se pudo registrar la cooperativa.', 500);
  }

  return normalizarCooperativa(cooperativaCreada);
}
