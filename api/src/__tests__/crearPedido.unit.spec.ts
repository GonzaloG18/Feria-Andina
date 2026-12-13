import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResultadoConsulta } from '../config/db.js';

vi.mock('../config/db.js', () => ({
  consultar: vi.fn(),
  ejecutarEnTransaccion: vi.fn(),
  cerrarBaseDatos: vi.fn(),
  obtenerModoMotorActual: vi.fn(() => 'mysql'),
  poolDb: { end: vi.fn(), query: vi.fn() },
}));

import { ejecutarEnTransaccion, type ClienteTransaccion } from '../config/db.js';
import { ErrorAplicacion } from '../middlewares/errores.js';
import { crearPedido } from '../services/pedidoService.js';

interface ProductoEnMemoria {
  readonly id: string;
  readonly nombre: string;
  readonly unidad: string;
  readonly cooperativaId: string;
  readonly precioUnitario: number;
  stock: number;
}

interface PedidoInsertadoEnMemoria {
  readonly id: string;
  readonly compradorId: string;
  readonly cooperativaId: string;
  readonly estado: string;
  readonly total: number;
  readonly creadoEn: Date;
}

interface ConsultaRegistrada {
  readonly textoSql: string;
  readonly parametros: readonly unknown[];
}

const COOPERATIVA_ID = 'coop-1';
const COMPRADOR_ID = 'comprador-1';

const ejecutarEnTransaccionMock = vi.mocked(ejecutarEnTransaccion);

let productos: Map<string, ProductoEnMemoria>;
let pedidosEnMemoria: Map<string, PedidoInsertadoEnMemoria>;
let consultas: ConsultaRegistrada[];

function crearResultado<T extends object>(filas: readonly object[]): ResultadoConsulta<T> {
  return {
    rowCount: filas.length,
    rows: [...filas] as T[],
  };
}

const clienteFalso: ClienteTransaccion = {
  async query<T extends object = Record<string, unknown>>(
    textoSql: string,
    parametros: readonly unknown[] = [],
  ): Promise<ResultadoConsulta<T>> {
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

    if (textoSql.startsWith('UPDATE productos SET stock = stock - ?')) {
      const cantidad = Number(parametros[0]);
      const producto = productos.get(String(parametros[1]));
      if (producto) {
        producto.stock -= cantidad;
      }
      return crearResultado<T>([]);
    }

    if (textoSql.includes('INSERT INTO pedidos')) {
      const idPedido = String(parametros[0]);
      pedidosEnMemoria.set(idPedido, {
        id: idPedido,
        compradorId: String(parametros[1]),
        cooperativaId: String(parametros[2]),
        estado: 'pendiente',
        total: Number(parametros[3]),
        creadoEn: new Date('2026-12-04T12:00:00.000Z'),
      });
      return crearResultado<T>([]);
    }

    if (textoSql.includes('FROM pedidos') && textoSql.includes('WHERE id = ?')) {
      const ped = pedidosEnMemoria.get(String(parametros[0]));
      return crearResultado<T>(ped ? [ped] : []);
    }

    if (textoSql.includes('INSERT INTO items_pedido')) {
      return crearResultado<T>([]);
    }

    throw new Error(`Consulta no contemplada por el doble de prueba: ${textoSql}`);
  },
};

function sembrarProducto(id: string, stock: number, precioUnitario = 3200): void {
  productos.set(id, {
    id,
    nombre: `Producto ${id}`,
    unidad: 'kg',
    cooperativaId: COOPERATIVA_ID,
    precioUnitario,
    stock,
  });
}

function stockDe(id: string): number | undefined {
  return productos.get(id)?.stock;
}

function seInsertoPedido(): boolean {
  return consultas.some((consulta) => consulta.textoSql.includes('INSERT INTO pedidos'));
}

beforeEach(() => {
  productos = new Map();
  pedidosEnMemoria = new Map();
  consultas = [];
  ejecutarEnTransaccionMock.mockReset();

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
      textoSql: 'UPDATE productos SET stock = stock - ? WHERE id = ?',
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

describe('crearPedido · Caso 4: datos inválidos (negativos, decimales y duplicados en el mismo pedido)', () => {
  it('rechaza con 400 cantidades negativas (-3) o decimales (1.5) sin abrir transacción', async () => {
    sembrarProducto('prod-1', 10);

    for (const cantidadInvalida of [-3, 1.5, Number.NaN]) {
      await expect(
        crearPedido({
          compradorId: COMPRADOR_ID,
          cooperativaId: COOPERATIVA_ID,
          items: [{ productoId: 'prod-1', cantidad: cantidadInvalida }],
        }),
      ).rejects.toMatchObject({ codigoEstado: 400 });
    }

    expect(ejecutarEnTransaccionMock).not.toHaveBeenCalled();
    expect(stockDe('prod-1')).toBe(10);
  });

  it('rechaza con 400 ítems duplicados del mismo productoId (incluso con espacios) para impedir evadir el tope de stock', async () => {
    sembrarProducto('prod-1', 5);

    await expect(
      crearPedido({
        compradorId: COMPRADOR_ID,
        cooperativaId: COOPERATIVA_ID,
        items: [
          { productoId: 'prod-1', cantidad: 3 },
          { productoId: '  prod-1  ', cantidad: 3 },
        ],
      }),
    ).rejects.toMatchObject({ codigoEstado: 400 });

    expect(ejecutarEnTransaccionMock).not.toHaveBeenCalled();
    expect(stockDe('prod-1')).toBe(5);
  });
});

describe('crearPedido · Caso 5: concurrencia y prevención de deadlocks en SELECT ... FOR UPDATE', () => {
  it('bloquea productos en orden alfabético determinista por productoId aunque lleguen desordenados', async () => {
    sembrarProducto('prod-z', 8, 1000);
    sembrarProducto('prod-a', 8, 2000);

    await crearPedido({
      compradorId: COMPRADOR_ID,
      cooperativaId: COOPERATIVA_ID,
      items: [
        { productoId: 'prod-z', cantidad: 1 },
        { productoId: 'prod-a', cantidad: 2 },
      ],
    });

    const bloqueosForUpdate = consultas
      .filter((c) => c.textoSql.includes('FOR UPDATE'))
      .map((c) => c.parametros[0]);

    expect(bloqueosForUpdate).toEqual(['prod-a', 'prod-z']);
  });
});
