'use client';

import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Catalogo } from './Catalogo';
import { ProveedoresCliente } from './ProveedoresCliente';

interface CooperativaDisponible {
  readonly id: string;
  readonly nombre: string;
  readonly region: string;
}

const COOPERATIVAS_DESTACADAS: readonly CooperativaDisponible[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    nombre: 'Coop. Puna Norte',
    region: 'Jujuy',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    nombre: 'Coop. Valle de Yungas',
    region: 'Salta',
  },
];

function obtenerCooperativaInicial(): string {
  const parametros = new URLSearchParams(window.location.search);
  const desdeQuery = parametros.get('cooperativaId')?.trim();
  if (desdeQuery) {
    return desdeQuery;
  }
  return (
    import.meta.env.VITE_COOPERATIVA_ID ??
    COOPERATIVAS_DESTACADAS[0]?.id ??
    '11111111-1111-4111-8111-111111111111'
  );
}

export function AplicacionCatalogo() {
  const [cooperativaId, setCooperativaId] = useState<string>(obtenerCooperativaInicial);
  const urlBaseApi = import.meta.env.VITE_API_URL ?? '/api';

  return (
    <ProveedoresCliente>
      <div style={{ maxWidth: '1120px', margin: '0 auto', padding: '28px 20px 48px' }}>
        <header
          style={{
            backgroundColor: '#2e5a36',
            color: '#ffffff',
            padding: '26px 30px',
            borderRadius: '12px',
            marginBottom: '24px',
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
            Red de Productores Regionales
          </p>
          <h1 style={{ margin: '6px 0 6px', fontSize: '1.95rem' }}>Feria Andina</h1>
          <p style={{ margin: 0, opacity: 0.92, fontSize: '0.95rem' }}>
            Catálogo directo de cooperativas andinas
          </p>

          <nav
            aria-label="Seleccionar cooperativa"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '10px',
              marginTop: '18px',
            }}
          >
            {COOPERATIVAS_DESTACADAS.map((cooperativa) => {
              const seleccionada = cooperativa.id === cooperativaId;
              return (
                <button
                  key={cooperativa.id}
                  type="button"
                  aria-pressed={seleccionada}
                  onClick={() => setCooperativaId(cooperativa.id)}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    border: seleccionada
                      ? '2px solid #ffffff'
                      : '1px solid rgba(255, 255, 255, 0.45)',
                    backgroundColor: seleccionada ? '#ffffff' : 'rgba(255, 255, 255, 0.12)',
                    color: seleccionada ? '#2e5a36' : '#ffffff',
                    fontWeight: 600,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                  }}
                >
                  {cooperativa.nombre} · {cooperativa.region}
                </button>
              );
            })}
          </nav>
        </header>

        <Catalogo cooperativaId={cooperativaId} paginaInicial={1} urlBaseApi={urlBaseApi} />
      </div>
    </ProveedoresCliente>
  );
}

const contenedorRaiz = document.getElementById('root');
if (contenedorRaiz) {
  createRoot(contenedorRaiz).render(
    <StrictMode>
      <AplicacionCatalogo />
    </StrictMode>,
  );
}
