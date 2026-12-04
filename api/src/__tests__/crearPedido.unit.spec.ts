import type { QueryResult, QueryResultRow } from 'pg';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../config/db.js', () => ({
  consultar: vi.fn(),
  ejecutarEnTransaccion: vi.fn(),
  poolDb: { end: vi.fn() },
}));

import { ejecutarEnTransaccion, type ClienteTransaccion } from '../config/db.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import { crearPedido } from '../services/pedidoService.js';

/**
 * Tests unitarios de la regla de negocio `crearPedido` (validación de stock al crear un pedido).
 * Cubre exactamente los casos borde validados:
 *   1. Compra exacta de todo el stock remanente (stock === cantidad).
 *   2. Compra sobre producto agotado (stock === 0) y stock + 1 (stock < cantidad).
 *   3. Cantidad en el límite inferior: 0 (inválida) vs 1 (mínimo válido).
 *
 * La base de datos se reemplaza por un doble en memoria que emula `ejecutarEnTransaccion`
 * (incluido el ROLLBACK ante errores) para aislar la lógica de negocio.
 */

interface ProductoEnMemoria {
  readonly id: string;
  readonly cooperativaId: string;
  readonly precioUnitario: number;
  stock: number;
}

interface ConsultaRegistrada {
  readonly textoSql: string;
  readonly parametros: readonly unknown[];
}

const COOPERATIVA_ID = 'coop-1';
const COMPRADOR_ID = 'comprador-1';

const ejecutarEnTransaccionMock = vi.mocked(ejecutarEnTransaccion);

let productos: Map<string, ProductoEnMemoria>;
let consultas: ConsultaRegistrada[];

function crearResultado<T extends QueryResultRow>(filas: readonly QueryResultRow[]): QueryResult<T> {
  return {
    command: 'SELECT',
    rowCount: filas.length,
    oid: 0,
    fields: [],
    // Única aserción: el doble devuelve filas genéricas que la capa de servicio tipa con <T>.
    rows: [...filas] as T[],
  };
}

/**
 * Doble de prueba del cliente transaccional: responde según la sentencia SQL recibida
 * y mantiene el stock en memoria.
 */
const clienteFalso: ClienteTransaccion = {
  async query<T extends QueryResultRow = QueryResultRow>(
    textoSql: string,
    parametros: readonly unknown[] = [],
  ): Promise<QueryResult<T>> {
    consultas.push({ textoSql, parametros });

    if (textoSql.includes('FROM cooperativas')) {
      return crearResultado<T>(
        parametros[0] === COOPERATIVA_ID ? [{ id: COOPERATIVA_ID, activa: true }] : [],
      );
    }

    if (textoSql.includes('FROM productos') && textoSql.includes('FOR UPDATE')) {
      const producto = productos.get(String(parametros[0]));
      return crearResultado<T>(producto ? [{ ...producto }] : []);
    }

    if (textoSql.startsWith('UPDATE productos SET stock = stock - $1')) {
      const cantidad = Number(parametros[0]);
      const producto = productos.get(String(parametros[1]));
      if (producto) {
        producto.stock -= cantidad;
      }
      return crearResultado<T>([]);
    }

    if (textoSql.includes('INSERT INTO pedidos')) {
      return crearResultado<T>([
        {
          id: 'pedido-1',
          compradorId: parametros[0],
          cooperativaId: parametros[1],
          estado: 'pendiente',
          total: parametros[2],
          creadoEn: new Date('2026-12-04T12:00:00.000Z'),
        },
      ]);
    }

    if (textoSql.includes('INSERT INTO items_pedido')) {
      return crearResultado<T>([{ id: `item-${String(parametros[1])}` }]);
    }

    throw new Error(`Consulta no contemplada por el doble de prueba: ${textoSql}`);
  },
};

function sembrarProducto(id: string, stock: number, precioUnitario = 3200): void {
  productos.set(id, { id, cooperativaId: COOPERATIVA_ID, precioUnitario, stock });
}

function stockDe(id: string): number | undefined {
  return productos.get(id)?.stock;
}

function seInsertoPedido(): boolean {
  return consultas.some((consulta) => consulta.textoSql.includes('INSERT INTO pedidos'));
}

beforeEach(() => {
  productos = new Map();
  consultas = [];
  ejecutarEnTransaccionMock.mockReset();

  // Emula BEGIN / COMMIT / ROLLBACK: si la operación falla, restaura el stock previo.
  ejecutarEnTransaccionMock.mockImplementation(async (operacion) => {
    const copiaStock = new Map([...productos].map(([id, producto]) => [id, producto.stock]));
    try {
      return await operacion(clienteFalso);
    } catch (error: unknown) {
      for (const [id, stockPrevio] of copiaStock) {
        const producto = productos.get(id);
        if (producto) {
          producto.stock = stockPrevio;
        }
      }
      throw error;
    }
  });
});

describe('crearPedido · Caso 1: compra exacta del stock remanente (stock === cantidad)', () => {
  it('crea el pedido, calcula el total y deja el stock exactamente en 0', async () => {
    sembrarProducto('prod-1', 5, 3200);

    const pedido = await crearPedido({
      compradorId: COMPRADOR_ID,
      cooperativaId: COOPERATIVA_ID,
      items: [{ productoId: 'prod-1', cantidad: 5 }],
    });

    expect(pedido.estado).toBe('pendiente');
    expect(pedido.total).toBe(16000);
    expect(pedido.items).toHaveLength(1);
    expect(pedido.items[0]).toMatchObject({
      productoId: 'prod-1',
      cantidad: 5,
      precioUnitario: 3200,
      subtotal: 16000,
    });
    expect(stockDe('prod-1')).toBe(0);
    expect(consultas).toContainEqual({
      textoSql: 'UPDATE productos SET stock = stock - $1 WHERE id = $2',
      parametros: [5, 'prod-1'],
    });
  });
});

describe('crearPedido · Caso 2: stock insuficiente en el límite (stock === 0 y stock + 1)', () => {
  it('rechaza con 409 la compra de 1 unidad de un producto agotado (stock === 0) sin crear el pedido', async () => {
    sembrarProducto('prod-1', 0);

    const promesa = crearPedido({
      compradorId: COMPRADOR_ID,
      cooperativaId: COOPERATIVA_ID,
      items: [{ productoId: 'prod-1', cantidad: 1 }],
    });

    await expect(promesa).rejects.toBeInstanceOf(ErrorAplicacion);
    await expect(promesa).rejects.toMatchObject({ codigoEstado: 409 });
    expect(seInsertoPedido()).toBe(false);
    expect(stockDe('prod-1')).toBe(0);
  });

  it('rechaza con 409 cuando se pide exactamente una unidad más que el stock (stock 4, cantidad 5)', async () => {
    sembrarProducto('prod-1', 4);

    await expect(
      crearPedido({
        compradorId: COMPRADOR_ID,
        cooperativaId: COOPERATIVA_ID,
        items: [{ productoId: 'prod-1', cantidad: 5 }],
      }),
    ).rejects.toMatchObject({ codigoEstado: 409 });

    expect(seInsertoPedido()).toBe(false);
    expect(stockDe('prod-1')).toBe(4);
  });
});

describe('crearPedido · Caso 3: cantidad en el límite inferior (0 inválida vs 1 mínima válida)', () => {
  it('rechaza con 400 una cantidad igual a 0 antes de abrir la transacción', async () => {
    sembrarProducto('prod-1', 10);

    await expect(
      crearPedido({
        compradorId: COMPRADOR_ID,
        cooperativaId: COOPERATIVA_ID,
        items: [{ productoId: 'prod-1', cantidad: 0 }],
      }),
    ).rejects.toMatchObject({ codigoEstado: 400 });

    expect(ejecutarEnTransaccionMock).not.toHaveBeenCalled();
    expect(consultas).toHaveLength(0);
    expect(stockDe('prod-1')).toBe(10);
  });

  it('acepta la cantidad mínima válida (1) y descuenta exactamente una unidad', async () => {
    sembrarProducto('prod-1', 10, 4500);

    const pedido = await crearPedido({
      compradorId: COMPRADOR_ID,
      cooperativaId: COOPERATIVA_ID,
      items: [{ productoId: 'prod-1', cantidad: 1 }],
    });

    expect(pedido.total).toBe(4500);
    expect(pedido.items[0]?.cantidad).toBe(1);
    expect(stockDe('prod-1')).toBe(9);
  });

  it('calcula subtotales y total en centavos enteros sin deriva de punto flotante (19.99 * 3 === 59.97)', async () => {
    sembrarProducto('prod-decimal', 10, 19.99);

    const pedido = await crearPedido({
      compradorId: COMPRADOR_ID,
      cooperativaId: COOPERATIVA_ID,
      items: [{ productoId: 'prod-decimal', cantidad: 3 }],
    });

    expect(pedido.total).toBe(59.97);
    expect(pedido.items[0]?.subtotal).toBe(59.97);
  });
});
