import { Pool, type PoolClient, type PoolConfig, type QueryResult, type QueryResultRow } from 'pg';

const cadenaConexion = process.env['DATABASE_URL'];

const configuracionPool: PoolConfig = {
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ...(cadenaConexion ? { connectionString: cadenaConexion } : {}),
};

export const poolDb = new Pool(configuracionPool);

/**
 * Ejecuta una consulta SQL parametrizada para prevenir inyección SQL.
 */
export async function consultar<T extends QueryResultRow>(
  textoSql: string,
  parametros: readonly unknown[] = [],
): Promise<QueryResult<T>> {
  return poolDb.query<T>(textoSql, [...parametros]);
}

/**
 * Ejecuta una operación dentro de una transacción PostgreSQL con rollback automático ante errores.
 */
export async function ejecutarEnTransaccion<T>(
  operacion: (cliente: PoolClient) => Promise<T>,
): Promise<T> {
  const cliente = await poolDb.connect();
  try {
    await cliente.query('BEGIN');
    const resultado = await operacion(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (error: unknown) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }
}
