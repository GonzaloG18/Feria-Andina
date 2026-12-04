import type { QueryResult, QueryResultRow } from 'pg';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ejecutarEnTransaccion, type ClientePoolTransaccional } from '../config/db.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ejecutarEnTransaccion · resiliencia ante fallo en ROLLBACK', () => {
  it('preserva el error original de negocio y descarta la conexión rota si ROLLBACK falla', async () => {
    const errorOriginal = new Error('Corte de red durante INSERT');
    const errorRollback = new Error('Socket cerrado al intentar ROLLBACK');
    const releaseMock = vi.fn<(err?: boolean | Error) => void>();

    const clienteSimulado: ClientePoolTransaccional = {
      async query<R extends QueryResultRow = QueryResultRow>(
        textoSql: string,
      ): Promise<QueryResult<R>> {
        if (textoSql === 'ROLLBACK') {
          throw errorRollback;
        }
        return { command: textoSql, rowCount: 0, oid: 0, fields: [], rows: [] };
      },
      release: releaseMock,
    };

    vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(
      ejecutarEnTransaccion(
        async () => {
          throw errorOriginal;
        },
        async () => clienteSimulado,
      ),
    ).rejects.toBe(errorOriginal);

    expect(releaseMock).toHaveBeenCalledTimes(1);
    expect(releaseMock).toHaveBeenCalledWith(errorRollback);
  });
});
