'use client';

import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Catalogo } from './Catalogo';
import { ProveedoresCliente } from './ProveedoresCliente';

interface EscenarioPrueba {
  readonly etiqueta: string;
  readonly cooperativaId: number;
  readonly urlBaseApi: string;
  readonly descripcion: string;
}

const ESCENARIOS: readonly EscenarioPrueba[] = [
  {
    etiqueta: 'Coop. 1 · Puna Norte (con stock, Sin stock y 2 páginas)',
    cooperativaId: 1,
    urlBaseApi: '/api-demo',
    descripcion:
      'Muestra productos en pesos argentinos ($), caso crítico stock === 0 ("Sin stock") y paginación activa (20 por página).',
  },
  {
    etiqueta: 'Coop. 2 · Valle de Yungas',
    cooperativaId: 2,
    urlBaseApi: '/api-demo',
    descripcion: 'Filtra el catálogo despachando obtenerCatalogoProductos({ cooperativaId: 2 }).',
  },
  {
    etiqueta: 'Coop. 3 · Lista vacía',
    cooperativaId: 3,
    urlBaseApi: '/api-demo',
    descripcion: 'Verifica visualmente el estado vacío cuando la cooperativa no tiene productos.',
  },
  {
    etiqueta: 'Probar Error 400 real (API Express)',
    cooperativaId: 0,
    urlBaseApi: '/api-real',
    descripcion:
      'Envía cooperativaId=0 al validador real de Express (GET /productos) y muestra el estado failed con botón Reintentar.',
  },
];

export function AppVistaCatalogo() {
  const [indiceActivo, setIndiceActivo] = useState<number>(0);
  const escenarioActual = ESCENARIOS[indiceActivo] ?? ESCENARIOS[0];

  if (!escenarioActual) {
    return null;
  }

  return (
    <ProveedoresCliente>
      <div style={{ maxWidth: '1120px', margin: '0 auto', padding: '28px 20px 48px' }}>
        <header
          style={{
            backgroundColor: '#2e5a36',
            color: '#ffffff',
            padding: '24px 28px',
            borderRadius: '12px',
            marginBottom: '20px',
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: '0.8rem',
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              opacity: 0.9,
            }}
          >
            Red de Productores Regionales · Vista Interactiva Redux Toolkit + CSS Modules
          </p>
          <h1 style={{ margin: '6px 0 8px', fontSize: '1.85rem' }}>
            Feria Andina · Catálogo de Productos
          </h1>
          <p style={{ margin: 0, opacity: 0.92, fontSize: '0.95rem' }}>
            {escenarioActual.descripcion}
          </p>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
              marginTop: '16px',
            }}
          >
            {ESCENARIOS.map((escenario, indice) => {
              const activo = indice === indiceActivo;
              return (
                <button
                  key={escenario.etiqueta}
                  type="button"
                  onClick={() => setIndiceActivo(indice)}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '8px',
                    border: activo ? '2px solid #ffffff' : '1px solid rgba(255,255,255,0.45)',
                    backgroundColor: activo ? '#ffffff' : 'rgba(255,255,255,0.12)',
                    color: activo ? '#2e5a36' : '#ffffff',
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                  }}
                >
                  {escenario.etiqueta}
                </button>
              );
            })}
          </div>
        </header>

        <Catalogo
          cooperativaId={escenarioActual.cooperativaId}
          paginaInicial={1}
          urlBaseApi={escenarioActual.urlBaseApi}
        />
      </div>
    </ProveedoresCliente>
  );
}

const contenedorRaiz = document.getElementById('root');
if (contenedorRaiz) {
  createRoot(contenedorRaiz).render(
    <StrictMode>
      <AppVistaCatalogo />
    </StrictMode>,
  );
}
