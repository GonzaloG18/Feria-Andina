import { cleanup, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Catalogo } from '../client/Catalogo';
import { TarjetaProducto } from '../client/TarjetaProducto';
import { crearStore } from '../store';
import type { ProductoCatalogo } from '../types/dominio';

const COOPERATIVA_UUID = '22222222-2222-4222-8222-222222222222';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('TarjetaProducto (React Testing Library)', () => {
  it('renderiza nombre por rol heading, precio formateado en pesos argentinos ($) y stock disponible cuando stock > 0', () => {
    const productoConStock: ProductoCatalogo = {
      id: 'prod-101',
      nombre: 'Miel Pura de Queñua',
      precio: 4500,
      stock: 19,
      cooperativaId: COOPERATIVA_UUID,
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
      id: 'prod-102',
      nombre: 'Quinua Real Orgánica',
      precio: 3200,
      stock: 0,
      cooperativaId: COOPERATIVA_UUID,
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
  it('renderiza estados de carga y tarjetas de productos al resolver GET /productos?cooperativaId=<uuid>&pagina=1', async () => {
    const respuestaSimulada = {
      productos: [
        {
          id: 'prod-1',
          nombre: 'Café de Altura Tostado',
          precio: 6800,
          stock: 12,
          cooperativaId: COOPERATIVA_UUID,
        },
        {
          id: 'prod-2',
          nombre: 'Manta Tejida en Telar',
          precio: 24500,
          stock: 0,
          cooperativaId: COOPERATIVA_UUID,
        },
      ],
      paginacion: {
        cooperativaId: COOPERATIVA_UUID,
        pagina: 1,
        porPagina: 20,
        cantidad: 2,
        haySiguiente: false,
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
        <Catalogo
          cooperativaId={COOPERATIVA_UUID}
          paginaInicial={1}
          urlBaseApi="http://127.0.0.1:4000"
        />
      </Provider>,
    );

    expect(screen.getByRole('status')).toBeDefined();

    const tituloCafe = await screen.findByRole('heading', { name: 'Café de Altura Tostado' });
    expect(tituloCafe).toBeDefined();
    expect(screen.getByText('$6.800')).toBeDefined();
    expect(screen.getByText('Sin stock')).toBeDefined();
    expect(screen.getByText('Página 1')).toBeDefined();
    expect(
      (screen.getByRole('button', { name: 'Siguiente' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('mantiene visible y habilitado el botón Anterior cuando una página posterior (> 1) viene vacía', async () => {
    const respuestaPaginaVacia = {
      productos: [],
      paginacion: {
        cooperativaId: COOPERATIVA_UUID,
        pagina: 2,
        porPagina: 20,
        cantidad: 0,
        haySiguiente: false,
      },
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(respuestaPaginaVacia), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const store = crearStore();
    render(
      <Provider store={store}>
        <Catalogo
          cooperativaId={COOPERATIVA_UUID}
          paginaInicial={2}
          urlBaseApi="http://127.0.0.1:4000"
        />
      </Provider>,
    );

    await screen.findByText(/No hay productos disponibles/);
    const botonAnterior = screen.getByRole('button', { name: 'Anterior' }) as HTMLButtonElement;
    expect(botonAnterior.disabled).toBe(false);
  });
});
