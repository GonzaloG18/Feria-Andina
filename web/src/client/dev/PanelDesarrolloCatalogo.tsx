'use client';

import { useState } from 'react';
import { Catalogo } from '../Catalogo';

interface EscenarioDesarrollo {
  readonly etiqueta: string;
  readonly cooperativaId: string;
  readonly urlBaseApi: string;
  readonly descripcion: string;
}

const ESCENARIOS_DEV: readonly EscenarioDesarrollo[] = [
  {
    etiqueta: 'Coop. Puna Norte (con stock, Sin stock y 2 páginas)',
    cooperativaId: '11111111-1111-4111-8111-111111111111',
    urlBaseApi: '/api-demo',
    descripcion:
      'Entorno DEV: productos en ARS ($), caso crítico stock === 0 ("Sin stock") y paginación con haySiguiente.',
  },
  {
    etiqueta: 'Coop. Valle de Yungas',
    cooperativaId: '22222222-2222-4222-8222-222222222222',
    urlBaseApi: '/api-demo',
    descripcion: 'Entorno DEV: cambio de cooperativa con cancelación automática de petición en vuelo.',
  },
  {
    etiqueta: 'Coop. Lista vacía',
    cooperativaId: '33333333-3333-4333-8333-333333333333',
    urlBaseApi: '/api-demo',
    descripcion: 'Entorno DEV: estado vacío cuando la cooperativa no tiene productos publicados.',
  },
  {
    etiqueta: 'Probar Error 400 (UUID inválido en Express)',
    cooperativaId: 'id-no-uuid',
    urlBaseApi: '/api-real',
    descripcion: 'Entorno DEV: valida el estado failed y el botón Reintentar contra Express.',
  },
];

/**
 * Panel exclusivo para desarrollo local (`import.meta.env.DEV === true`).
 * Se excluye automáticamente del bundle de producción mediante tree-shaking de Vite.
 */
export function PanelDesarrolloCatalogo() {
  const [indiceActivo, setIndiceActivo] = useState<number>(0);
  const escenario = ESCENARIOS_DEV[indiceActivo] ?? ESCENARIOS_DEV[0];

  if (!escenario) {
    return null;
  }

  return (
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
          Modo Desarrollo Local · Feria Andina
        </p>
        <h1 style={{ margin: '6px 0 8px', fontSize: '1.85rem' }}>
          Catálogo de Productos (Vista DEV)
        </h1>
        <p style={{ margin: 0, opacity: 0.92, fontSize: '0.95rem' }}>{escenario.descripcion}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '16px' }}>
          {ESCENARIOS_DEV.map((item, indice) => {
            const activo = indice === indiceActivo;
            return (
              <button
                key={item.etiqueta}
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
                {item.etiqueta}
              </button>
            );
          })}
        </div>
      </header>
      <Catalogo
        cooperativaId={escenario.cooperativaId}
        paginaInicial={1}
        urlBaseApi={escenario.urlBaseApi}
      />
    </div>
  );
}
