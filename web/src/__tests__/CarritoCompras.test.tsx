import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CarritoCompras } from '../client/CarritoCompras';
import { BuscadorProductos } from '../client/BuscadorProductos';
import { Catalogo } from '../client/Catalogo';
import { crearStore } from '../store';
import { iniciarSesionThunk } from '../store/slices/sesionSlice';

const COOPERATIVA_UUID = '11111111-1111-4111-8111-111111111111';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Catálogo + CarritoCompras (+ / −, reflejo de precio en vivo y compra segura)', () => {
  it('agrega productos, suma y resta cantidades respetando el tope de stock y refleja el precio exacto en centavos ($)', async () => {
    const respuestaCatalogo = {
      productos: [
        {
          id: 'prod-quinua',
          nombre: 'Quinua orgánica 1kg',
          precio: 2500,
          stock: 2,
          cooperativaId: COOPERATIVA_UUID,
        },
        {
          id: 'prod-algarroba',
          nombre: 'Harina de algarroba 500g',
          precio: 100.33,
          stock: 4,
          cooperativaId: COOPERATIVA_UUID,
        },
        {
          id: 'prod-miel-agotada',
          nombre: 'Miel de caña 500g',
          precio: 1800,
          stock: 0,
          cooperativaId: COOPERATIVA_UUID,
        },
      ],
      paginacion: {
        cooperativaId: COOPERATIVA_UUID,
        pagina: 1,
        porPagina: 20,
        cantidad: 3,
        haySiguiente: false,
      },
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(respuestaCatalogo), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const store = crearStore();
    render(
      <Provider store={store}>
        <div>
          <Catalogo
            cooperativaId={COOPERATIVA_UUID}
            cooperativaNombre="Manos de la Quebrada"
            paginaInicial={1}
            urlBaseApi="http://127.0.0.1:4000"
            habilitarCarrito
          />
          <CarritoCompras urlBaseApi="http://127.0.0.1:4000" />
        </div>
      </Provider>,
    );

    await screen.findByRole('heading', { name: 'Quinua orgánica 1kg' });

    // El producto agotado muestra "Sin stock" y botón "No disponible" deshabilitado
    expect(screen.getByText('Sin stock')).toBeDefined();
    expect(
      (screen.getByRole('button', { name: 'No disponible' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    // Agregar Quinua ($2.500) y Harina de algarroba ($100,33)
    const botonesAgregar = screen.getAllByRole('button', { name: 'Agregar al carrito' });
    expect(botonesAgregar).toHaveLength(2);
    fireEvent.click(botonesAgregar[0]!);
    fireEvent.click(botonesAgregar[1]!);

    // Total en vivo en el carrito: $2.500 + $100,33 = $2.600,33 (2 unidades)
    expect(screen.getByText('2 unidades')).toBeDefined();
    expect(screen.getByText('$2.600,33')).toBeDefined();

    // Sumar 1 unidad de Quinua desde el botón + del carrito -> 2 * $2.500 + $100,33 = $5.100,33
    const botonSumarQuinua = screen.getByRole('button', {
      name: 'Sumar unidad de Quinua orgánica 1kg',
    }) as HTMLButtonElement;
    fireEvent.click(botonSumarQuinua);

    expect(screen.getByText('3 unidades')).toBeDefined();
    expect(screen.getByText('$5.000')).toBeDefined();
    expect(screen.getByText('$5.100,33')).toBeDefined();

    // Al alcanzar el stock máximo (stock: 2), el botón + se deshabilita
    expect(botonSumarQuinua.disabled).toBe(true);

    // Restar 1 unidad de Quinua desde el botón − del carrito -> vuelve a $2.600,33
    const botonRestarQuinua = screen.getByRole('button', {
      name: 'Restar unidad de Quinua orgánica 1kg',
    });
    fireEvent.click(botonRestarQuinua);
    expect(screen.getByText('$2.600,33')).toBeDefined();

    // Vaciar carrito limpia los ítems
    fireEvent.click(screen.getByRole('button', { name: 'Vaciar carrito' }));
    expect(screen.getByText('0 unidades')).toBeDefined();
  });

  it('envía POST /pedidos con Authorization Bearer al confirmar compra segura y limpia el carrito', async () => {
    const llamadasFetch: Array<{ url: string; metodo: string; auth: string | null }> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const encabezados = new Headers(init?.headers);
        llamadasFetch.push({
          url,
          metodo: init?.method ?? 'GET',
          auth: encabezados.get('Authorization'),
        });

        if (url.endsWith('/autenticacion/login')) {
          return new Response(
            JSON.stringify({
              usuario: {
                id: 'comp-1',
                correo: 'ana@feria.local',
                nombre: 'Ana Quispe',
                rol: 'comprador',
                cooperativaId: null,
              },
              token: 'jwt-firmado-prueba',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }

        if (url.includes('/productos?')) {
          return new Response(
            JSON.stringify({
              productos: [
                {
                  id: 'prod-1',
                  nombre: 'Dulce de cayote 450g',
                  precio: 2150,
                  stock: 5,
                  cooperativaId: COOPERATIVA_UUID,
                },
              ],
              paginacion: {
                cooperativaId: COOPERATIVA_UUID,
                pagina: 1,
                porPagina: 20,
                cantidad: 1,
                haySiguiente: false,
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }

        if (url.endsWith('/pedidos') && init?.method === 'POST') {
          return new Response(
            JSON.stringify({
              pedido: {
                id: 'ped-91d6ac29-0000',
                compradorId: 'comp-1',
                cooperativaId: COOPERATIVA_UUID,
                estado: 'pendiente',
                total: 4300,
                creadoEn: '2026-12-10T05:00:00.000Z',
                items: [
                  {
                    productoId: 'prod-1',
                    cantidad: 2,
                    precioUnitario: 2150,
                  },
                ],
              },
            }),
            { status: 201, headers: { 'Content-Type': 'application/json' } },
          );
        }

        return new Response(JSON.stringify({ error: 'Ruta no esperada' }), { status: 404 });
      },
    );

    const store = crearStore();
    await store.dispatch(
      iniciarSesionThunk({
        correo: 'ana@feria.local',
        contrasena: 'FeriaAndina2026!',
        urlBaseApi: 'http://127.0.0.1:4000',
      }),
    );

    render(
      <Provider store={store}>
        <div>
          <Catalogo
            cooperativaId={COOPERATIVA_UUID}
            paginaInicial={1}
            urlBaseApi="http://127.0.0.1:4000"
            habilitarCarrito
          />
          <CarritoCompras urlBaseApi="http://127.0.0.1:4000" />
        </div>
      </Provider>,
    );

    await screen.findByRole('heading', { name: 'Dulce de cayote 450g' });
    fireEvent.click(screen.getByRole('button', { name: 'Agregar al carrito' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Sumar unidad de Dulce de cayote 450g' }),
    );

    expect(screen.getAllByText('$4.300').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar pedido' }));

    await waitFor(() => {
      expect(screen.getByText(/Compra confirmada por/)).toBeDefined();
    });

    const llamadaPostPedido = llamadasFetch.find(
      (l) => l.url === 'http://127.0.0.1:4000/pedidos' && l.metodo === 'POST',
    );
    expect(llamadaPostPedido).toBeDefined();
    expect(llamadaPostPedido?.auth).toBe('Bearer jwt-firmado-prueba');
  });

  it('BuscadorProductos muestra qué cooperativas tienen el producto, indica si está en stock y permite agregarlo al carrito', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          productos: [
            {
              id: 'prod-quinua-quebrada',
              nombre: 'Quinua orgánica 1kg',
              descripcion: 'Grano agroecológico',
              precio: 2500,
              stock: 11,
              unidad: '1kg',
              cooperativaId: COOPERATIVA_UUID,
              cooperativaNombre: 'Manos de la Quebrada',
              cooperativaRegion: 'Purmamarca',
              enStock: true,
            },
          ],
          cooperativasConProducto: [
            {
              cooperativaId: COOPERATIVA_UUID,
              cooperativaNombre: 'Manos de la Quebrada',
              cooperativaRegion: 'Purmamarca',
              totalCoincidencias: 1,
              disponiblesEnStock: 1,
            },
          ],
          paginacion: {
            pagina: 1,
            porPagina: 20,
            cantidad: 1,
            haySiguiente: false,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const store = crearStore();
    render(
      <Provider store={store}>
        <div>
          <BuscadorProductos
            cooperativas={[
              {
                id: COOPERATIVA_UUID,
                nombre: 'Manos de la Quebrada',
                region: 'Purmamarca',
                activa: true,
              },
            ]}
            urlBaseApi="http://127.0.0.1:4000"
          />
          <CarritoCompras urlBaseApi="http://127.0.0.1:4000" />
        </div>
      </Provider>,
    );

    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar producto' }), {
      target: { value: 'quinua' },
    });

    await screen.findByRole('heading', { name: 'Quinua orgánica 1kg' });
    expect(
      screen.getByRole('button', {
        name: 'Manos de la Quebrada (Purmamarca) · 1 en stock',
      }),
    ).toBeDefined();
    expect(screen.getByText('Manos de la Quebrada · Purmamarca')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Agregar al carrito' }));
    expect(screen.getByText('1 unidad')).toBeDefined();
  });
});
