import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  convertirPlaceholdersMysqlAPosicionales,
  ejecutarEnTransaccion,
  type ClientePoolTransaccional,
  type ResultadoConsulta,
} from '../config/db.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ejecutarEnTransaccion · resiliencia ante fallo en ROLLBACK', () => {
  it('preserva el error original de negocio y descarta la conexión rota si ROLLBACK falla', async () => {
    const errorOriginal = new Error('Corte de red durante INSERT');
    const errorRollback = new Error('Socket cerrado al intentar ROLLBACK');
    const releaseMock = vi.fn<(err?: boolean | Error) => void>();

    const clienteSimulado: ClientePoolTransaccional = {
      async query<R extends object = Record<string, unknown>>(
        textoSql: string,
      ): Promise<ResultadoConsulta<R>> {
        if (textoSql === 'ROLLBACK') {
          throw errorRollback;
        }
        return { rowCount: 0, rows: [] };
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

  it('traduce marcadores ? de MySQL sin alterar signos de interrogación dentro de literales SQL', () => {
    const sql = "SELECT id FROM productos WHERE nombre = '¿Quinua?' AND cooperativa_id = ? LIMIT ? OFFSET ?";
    expect(convertirPlaceholdersMysqlAPosicionales(sql)).toBe(
      "SELECT id FROM productos WHERE nombre = '¿Quinua?' AND cooperativa_id = $1 LIMIT $2 OFFSET $3",
    );
  });
});
