'use client';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Catalogo } from './Catalogo';
import { PanelDesarrolloCatalogo } from './dev/PanelDesarrolloCatalogo';
import { ProveedoresCliente } from './ProveedoresCliente';

const COOPERATIVA_POR_DEFECTO = '11111111-1111-4111-8111-111111111111';

function leerCooperativaDesdeUrl(): string {
  const parametros = new URLSearchParams(window.location.search);
  const desdeQuery = parametros.get('cooperativaId')?.trim();
  if (desdeQuery) {
    return desdeQuery;
  }
  return import.meta.env.VITE_COOPERATIVA_ID ?? COOPERATIVA_POR_DEFECTO;
}

export function AplicacionCatalogo() {
  if (import.meta.env.DEV) {
    return (
      <ProveedoresCliente>
        <PanelDesarrolloCatalogo />
      </ProveedoresCliente>
    );
  }

  const cooperativaId = leerCooperativaDesdeUrl();
  const urlBaseApi = import.meta.env.VITE_API_URL ?? '/api';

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
          <p style={{ margin: 0, fontSize: '0.8rem', letterSpacing: '0.08em', textTransform: 'uppercase', opacity: 0.9 }}>
            Red de Productores Regionales
          </p>
          <h1 style={{ margin: '6px 0 4px', fontSize: '1.85rem' }}>Feria Andina</h1>
          <p style={{ margin: 0, opacity: 0.92 }}>Catálogo directo de cooperativas andinas</p>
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
