import type { Producto } from '../types/dominio';
import { listarProductos } from '../services/productoService';
import { ProveedoresCliente } from '../client/ProveedoresCliente';
import { ListaProductosCliente } from '../client/ListaProductosCliente';

interface CatalogoServerProps {
  readonly productos?: readonly Producto[];
  readonly urlBaseApi?: string;
  readonly avisoEstado?: string;
}

/**
 * Componente servidor (RSC): obtiene datos del catálogo mediante productoService
 * y delega la interactividad de Redux Toolkit + MUI al límite `'use client'`.
 */
export async function CatalogoServer({
  productos,
  urlBaseApi,
  avisoEstado,
}: CatalogoServerProps) {
  const productosCatalogo = productos ?? (await listarProductos(urlBaseApi));

  return (
    <ProveedoresCliente productosIniciales={productosCatalogo}>
      <div style={{ maxWidth: '1120px', margin: '0 auto', padding: '32px 24px' }}>
        <header
          style={{
            backgroundColor: '#2e5a36',
            color: '#ffffff',
            padding: '28px 32px',
            borderRadius: '12px',
            marginBottom: '24px',
          }}
        >
          <p style={{ margin: 0, fontSize: '0.85rem', letterSpacing: '0.08em', textTransform: 'uppercase', opacity: 0.9 }}>
            Red de Productores Regionales
          </p>
          <h1 style={{ margin: '8px 0 6px', fontSize: '2rem' }}>Feria Andina</h1>
          <p style={{ margin: 0, opacity: 0.92 }}>
            Catálogo directo de cooperativas andinas · React + TypeScript + Redux Toolkit + MUI
          </p>
          {avisoEstado ? (
            <p
              style={{
                marginTop: '14px',
                marginBottom: 0,
                padding: '8px 12px',
                backgroundColor: 'rgba(255, 255, 255, 0.14)',
                borderRadius: '6px',
                fontSize: '0.875rem',
              }}
            >
              {avisoEstado}
            </p>
          ) : null}
        </header>
        <main>
          <ListaProductosCliente productosIniciales={productosCatalogo} />
        </main>
      </div>
    </ProveedoresCliente>
  );
}
