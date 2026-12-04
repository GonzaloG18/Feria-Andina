import type { QueryResult, QueryResultRow } from 'pg';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../config/db.js', () => ({
  consultar: vi.fn(),
  ejecutarEnTransaccion: vi.fn(),
  poolDb: { end: vi.fn() },
}));

import { crearAplicacion } from '../app.js';
import { consultar } from '../config/db.js';
import type { ProductoCatalogo } from '../services/productoService.js';

const consultarMock = vi.mocked(consultar);

function crearResultadoMock<T extends QueryResultRow>(filas: T[]): QueryResult<T> {
  return {
    command: 'SELECT',
    rowCount: filas.length,
    oid: 0,
    fields: [],
    rows: filas,
  };
}

describe('GET /productos · Catálogo paginado por cooperativa (Supertest)', () => {
  const app = crearAplicacion();

  beforeEach(() => {
    consultarMock.mockReset();
  });

  it('responde 200 OK filtrando por cooperativaId y aplicando paginación por defecto (página 1, 20 por página)', async () => {
    const filasSimuladas: ProductoCatalogo[] = [
      { id: 10, nombre: 'Quinua Real Orgánica', precio: 3200, stock: 45, cooperativa_id: 4 },
      { id: 11, nombre: 'Miel Pura de Queñua', precio: 4500, stock: 19, cooperativa_id: 4 },
    ];
    consultarMock.mockResolvedValueOnce(crearResultadoMock(filasSimuladas));

    const respuesta = await request(app).get('/productos').query({ cooperativaId: '4' });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({
      productos: filasSimuladas,
      paginacion: {
        cooperativaId: 4,
        pagina: 1,
        porPagina: 20,
        cantidad: 2,
      },
    });

    expect(consultarMock).toHaveBeenCalledTimes(1);
    const llamada = consultarMock.mock.calls[0];
    expect(llamada).toBeDefined();
    const [sqlEjecutado, parametrosEjecutados] = llamada ?? ['', []];

    expect(sqlEjecutado).toContain(
      'SELECT id, nombre, precio_unitario AS precio, stock, cooperativa_id',
    );
    expect(sqlEjecutado).not.toContain('SELECT *');
    expect(sqlEjecutado).toContain('WHERE cooperativa_id = $1');
    expect(sqlEjecutado).toContain('LIMIT $2 OFFSET $3');
    expect(parametrosEjecutados).toEqual([4, 20, 0]);
  });

  it('responde 200 OK calculando correctamente el OFFSET para páginas posteriores (ej. pagina=3 -> OFFSET 40)', async () => {
    consultarMock.mockResolvedValueOnce(crearResultadoMock<ProductoCatalogo>([]));

    const respuesta = await request(app)
      .get('/productos')
      .query({ cooperativaId: '7', pagina: '3' });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.paginacion).toEqual({
      cooperativaId: 7,
      pagina: 3,
      porPagina: 20,
      cantidad: 0,
    });
    expect(consultarMock).toHaveBeenCalledWith(expect.any(String), [7, 20, 40]);
  });

  it('responde 400 Bad Request cuando falta el parámetro obligatorio cooperativaId', async () => {
    const respuesta = await request(app).get('/productos');

    expect(respuesta.status).toBe(400);
    expect(respuesta.body).toEqual({
      error: expect.stringContaining('cooperativaId'),
    });
    expect(consultarMock).not.toHaveBeenCalled();
  });

  it('responde 400 Bad Request cuando cooperativaId no es un entero positivo válido', async () => {
    const rTexto = await request(app).get('/productos').query({ cooperativaId: 'no-numerico' });
    expect(rTexto.status).toBe(400);
    expect(rTexto.body).toHaveProperty('error');

    const rCero = await request(app).get('/productos').query({ cooperativaId: '0' });
    expect(rCero.status).toBe(400);
    expect(rCero.body).toHaveProperty('error');

    expect(consultarMock).not.toHaveBeenCalled();
  });

  it('responde 400 Bad Request cuando pagina tiene un valor inválido (texto, negativo, cero o decimal)', async () => {
    const valoresInvalidos = ['abc', '-1', '0', '1.5'];

    for (const paginaInvalida of valoresInvalidos) {
      const respuesta = await request(app)
        .get('/productos')
        .query({ cooperativaId: '4', pagina: paginaInvalida });

      expect(respuesta.status).toBe(400);
      expect(respuesta.body).toEqual({
        error: expect.stringContaining('pagina'),
      });
    }

    expect(consultarMock).not.toHaveBeenCalled();
  });
});
