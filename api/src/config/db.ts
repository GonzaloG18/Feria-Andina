import {
  Pool,
  types,
  type PoolConfig,
  type QueryResult,
  type QueryResultRow,
} from 'pg';

/**
 * OID de PostgreSQL para columnas `NUMERIC` / `DECIMAL`.
 * Convierte el texto decimal a `number` redondeado a 2 decimales para evitar artefactos binarios.
 */
const OID_NUMERIC = 1700;
types.setTypeParser(OID_NUMERIC, (valor: string) => Math.round(Number.parseFloat(valor) * 100) / 100);

const cadenaConexion = process.env['DATABASE_URL'];

const configuracionPool: PoolConfig = {
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ...(cadenaConexion ? { connectionString: cadenaConexion } : {}),
};

export const poolDb = new Pool(configuracionPool);

/**
 * Cliente mínimo expuesto dentro de una transacción: solo permite consultas parametrizadas.
 */
export interface ClienteTransaccion {
  query<T extends QueryResultRow = QueryResultRow>(
    textoSql: string,
    parametros?: readonly unknown[],
  ): Promise<QueryResult<T>>;
}

export interface ClientePoolTransaccional extends ClienteTransaccion {
  release(err?: boolean | Error): void;
}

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
 * Ejecuta una operación dentro de una transacción PostgreSQL protegiendo el error original
 * si falla el `ROLLBACK` y descartando conexiones defectuosas del pool.
 */
export async function ejecutarEnTransaccion<T>(
  operacion: (cliente: ClienteTransaccion) => Promise<T>,
  obtenerCliente: () => Promise<ClientePoolTransaccional> = () => poolDb.connect(),
): Promise<T> {
  const cliente = await obtenerCliente();
  const clienteTransaccion: ClienteTransaccion = {
    query: <R extends QueryResultRow = QueryResultRow>(
      textoSql: string,
      parametros: readonly unknown[] = [],
    ) => cliente.query<R>(textoSql, [...parametros]),
  };

  let errorEnRollback: Error | undefined;

  try {
    await cliente.query('BEGIN');
    const resultado = await operacion(clienteTransaccion);
    await cliente.query('COMMIT');
    return resultado;
  } catch (error: unknown) {
    try {
      await cliente.query('ROLLBACK');
    } catch (falloRollback: unknown) {
      errorEnRollback =
        falloRollback instanceof Error
          ? falloRollback
          : new Error('Error al revertir la transacción en PostgreSQL.');
      console.error('[db:rollback]', errorEnRollback.message);
    }
    throw error;
  } finally {
    cliente.release(errorEnRollback);
  }
}
