import { cleanup, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Catalogo } from '../client/Catalogo';
import { TarjetaProducto } from '../client/TarjetaProducto';
import { crearStore } from '../store';
import type { ProductoCatalogo } from '../types/dominio';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('TarjetaProducto (React Testing Library)', () => {
  it('renderiza nombre por rol heading, precio formateado en pesos argentinos ($) y stock disponible cuando stock > 0', () => {
    const productoConStock: ProductoCatalogo = {
      id: 101,
      nombre: 'Miel Pura de Queñua',
      precio: 4500,
      stock: 19,
      cooperativa_id: 4,
    };

    render(<TarjetaProducto producto={productoConStock} />);

    expect(screen.getByRole('article')).toBeDefined();
    expect(
      screen.getByRole('heading', { name: 'Miel Pura de Queñua', level: 3 }),
    ).toBeDefined();
    expect(screen.getByText('$4.500')).toBeDefined();
    expect(screen.getByText('Stock disponible: 19')).toBeDefined();
    expect(screen.queryByText('Sin stock')).toBeNull();
  });

  it('muestra exactamente el texto "Sin stock" en el caso crítico donde stock === 0', () => {
    const productoAgotado: ProductoCatalogo = {
      id: 102,
      nombre: 'Quinua Real Orgánica',
      precio: 3200,
      stock: 0,
      cooperativa_id: 4,
    };

    render(<TarjetaProducto producto={productoAgotado} />);

    expect(
      screen.getByRole('heading', { name: 'Quinua Real Orgánica', level: 3 }),
    ).toBeDefined();
    expect(screen.getByText('$3.200')).toBeDefined();
    expect(screen.getByText('Sin stock')).toBeDefined();
  });
});

describe('Catalogo conectado a Redux Toolkit (useAppSelector / useAppDispatch)', () => {
  it('renderiza estados de carga y tarjetas de productos al resolver GET /productos?cooperativaId=X&pagina=Y', async () => {
    const respuestaSimulada = {
      productos: [
        { id: 1, nombre: 'Café de Altura Tostado', precio: 6800, stock: 12, cooperativa_id: 7 },
        { id: 2, nombre: 'Manta Tejida en Telar', precio: 24500, stock: 0, cooperativa_id: 7 },
      ],
      paginacion: {
        cooperativaId: 7,
        pagina: 1,
        porPagina: 20,
        cantidad: 2,
      },
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(respuestaSimulada), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const store = crearStore();
    render(
      <Provider store={store}>
        <Catalogo cooperativaId={7} paginaInicial={1} urlBaseApi="http://127.0.0.1:4000" />
      </Provider>,
    );

    expect(screen.getByRole('status')).toBeDefined();

    const tituloCafe = await screen.findByRole('heading', { name: 'Café de Altura Tostado' });
    expect(tituloCafe).toBeDefined();
    expect(screen.getByText('$6.800')).toBeDefined();
    expect(screen.getByText('Sin stock')).toBeDefined();
    expect(screen.getByText('Página 1')).toBeDefined();
  });
});
