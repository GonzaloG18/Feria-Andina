'use client';

import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { listarCooperativas } from '../services/cooperativaService';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { vaciarCarrito } from '../store/slices/carritoSlice';
import { cerrarSesion } from '../store/slices/sesionSlice';
import type { Cooperativa } from '../types/dominio';
import { BuscadorProductos } from './BuscadorProductos';
import { CarritoCompras } from './CarritoCompras';
import { Catalogo } from './Catalogo';
import estilos from './FeriaAndinaApp.module.css';
import { PanelCooperativa } from './PanelCooperativa';
import { PantallaAcceso } from './PantallaAcceso';
import { ProveedoresCliente } from './ProveedoresCliente';
import { VistaMisPedidos } from './VistaMisPedidos';

const COOPERATIVAS_RESPALDO: readonly Cooperativa[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    nombre: 'Manos de la Quebrada',
    region: 'Purmamarca',
    activa: true,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    nombre: 'Puna Alta',
    region: 'Abra Pampa',
    activa: true,
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    nombre: 'Valles Calchaquíes',
    region: 'Cafayate',
    activa: true,
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    nombre: 'Tejidos del Cardón',
    region: 'Cachi',
    activa: true,
  },
  {
    id: '55555555-5555-4555-8555-555555555555',
    nombre: 'Sabores de Yavi',
    region: 'La Quiaca',
    activa: true,
  },
];

type VistaComprador = 'catalogo' | 'pedidos';

function obtenerCooperativaInicial(): string {
  if (typeof window !== 'undefined') {
    const parametros = new URLSearchParams(window.location.search);
    const desdeQuery = parametros.get('cooperativaId')?.trim();
    if (desdeQuery) {
      return desdeQuery;
    }
  }
  return (
    import.meta.env.VITE_COOPERATIVA_ID ??
    COOPERATIVAS_RESPALDO[0]?.id ??
    '11111111-1111-4111-8111-111111111111'
  );
}

function ContenidoFeriaAndina() {
  const dispatch = useAppDispatch();
  const usuario = useAppSelector((state) => state.sesion.usuario);
  const urlBaseApi = import.meta.env.VITE_API_URL ?? '/api';

  const [cooperativas, setCooperativas] = useState<readonly Cooperativa[]>(COOPERATIVAS_RESPALDO);
  const [cooperativaId, setCooperativaId] = useState<string>(obtenerCooperativaInicial);
  const [vistaComprador, setVistaComprador] = useState<VistaComprador>('catalogo');
  const [marcaRecargaCatalogo, setMarcaRecargaCatalogo] = useState<number>(0);
  const [modoBusquedaActivo, setModoBusquedaActivo] = useState<boolean>(false);

  useEffect(() => {
    const controlador = new AbortController();
    void listarCooperativas(urlBaseApi, controlador.signal)
      .then((lista) => {
        if (lista.length > 0) {
          setCooperativas(lista);
          setCooperativaId((actual) =>
            lista.some((c) => c.id === actual) ? actual : (lista[0]?.id ?? actual),
          );
        }
      })
      .catch(() => {
        // Conserva la lista de respaldo si la API aún no respondió.
      });

    return () => {
      controlador.abort();
    };
  }, [urlBaseApi]);

  const cooperativaSeleccionada =
    cooperativas.find((c) => c.id === cooperativaId) ?? cooperativas[0];

  const manejarSalir = (): void => {
    dispatch(vaciarCarrito());
    dispatch(cerrarSesion());
    setVistaComprador('catalogo');
  };

  return (
    <div className={estilos['lienzoApp'] ?? 'lienzoApp'}>
      <header className={estilos['barraSuperior'] ?? 'barraSuperior'}>
        <div className={estilos['contenedorBarra'] ?? 'contenedorBarra'}>
          <div className={estilos['marca'] ?? 'marca'}>
            <div className={estilos['iconoMarca'] ?? 'iconoMarca'} aria-hidden="true">
              FA
            </div>
            <div>
              <h1 className={estilos['tituloMarca'] ?? 'tituloMarca'}>Feria Andina</h1>
              <p className={estilos['subtituloMarca'] ?? 'subtituloMarca'}>
                Red de Cooperativas Regionales · Comercio Justo
              </p>
            </div>
          </div>

          {usuario ? (
            <div className={estilos['perfilBarra'] ?? 'perfilBarra'}>
              <span className={estilos['chipUsuario'] ?? 'chipUsuario'}>
                {usuario.nombre} ({usuario.rol})
              </span>
              <button
                type="button"
                className={estilos['botonSalir'] ?? 'botonSalir'}
                onClick={manejarSalir}
              >
                Salir
              </button>
            </div>
          ) : null}
        </div>
        <div className={estilos['guardaAndina'] ?? 'guardaAndina'} aria-hidden="true" />
      </header>

      <main className={estilos['cuerpoPrincipal'] ?? 'cuerpoPrincipal'}>
        {!usuario ? (
          <PantallaAcceso cooperativas={cooperativas} urlBaseApi={urlBaseApi} />
        ) : usuario.rol === 'cooperativa' ? (
          <PanelCooperativa urlBaseApi={urlBaseApi} />
        ) : (
          <>
            <div className={estilos['barraNavegacionVista'] ?? 'barraNavegacionVista'}>
              <nav
                className={estilos['pestanasModo'] ?? 'pestanasModo'}
                aria-label="Secciones comprador"
              >
                <button
                  type="button"
                  className={
                    vistaComprador === 'catalogo'
                      ? (estilos['botonPestanaActiva'] ?? 'botonPestanaActiva')
                      : (estilos['botonPestana'] ?? 'botonPestana')
                  }
                  onClick={() => setVistaComprador('catalogo')}
                >
                  Catálogo y carrito
                </button>
                <button
                  type="button"
                  className={
                    vistaComprador === 'pedidos'
                      ? (estilos['botonPestanaActiva'] ?? 'botonPestanaActiva')
                      : (estilos['botonPestana'] ?? 'botonPestana')
                  }
                  onClick={() => setVistaComprador('pedidos')}
                >
                  Mis pedidos
                </button>
              </nav>
            </div>

            {vistaComprador === 'pedidos' ? (
              <VistaMisPedidos urlBaseApi={urlBaseApi} />
            ) : (
              <div className={estilos['layoutTienda'] ?? 'layoutTienda'}>
                <div>
                  <BuscadorProductos
                    cooperativas={cooperativas}
                    urlBaseApi={urlBaseApi}
                    marcaRecarga={marcaRecargaCatalogo}
                    onCambioModoBusqueda={setModoBusquedaActivo}
                  />

                  {!modoBusquedaActivo ? (
                    <>
                      <div className={estilos['barraCooperativa'] ?? 'barraCooperativa'}>
                        <div className={estilos['selectorCoopGrupo'] ?? 'selectorCoopGrupo'}>
                          <label
                            htmlFor="selector-cooperativa-tienda"
                            style={{ fontWeight: 800, fontSize: '0.92rem', color: '#1e293b' }}
                          >
                            Cooperativa:
                          </label>
                          <select
                            id="selector-cooperativa-tienda"
                            className={estilos['entradaTexto'] ?? 'entradaTexto'}
                            value={cooperativaId}
                            onChange={(e) => setCooperativaId(e.target.value)}
                          >
                            {cooperativas.map((coop) => (
                              <option key={coop.id} value={coop.id}>
                                {coop.nombre} ({coop.region})
                              </option>
                            ))}
                          </select>
                        </div>

                        {cooperativaSeleccionada ? (
                          <span className={estilos['insigniaRegionDemo'] ?? 'insigniaRegionDemo'}>
                            {cooperativaSeleccionada.region} · Productores directos
                          </span>
                        ) : null}
                      </div>

                      <Catalogo
                        cooperativaId={cooperativaId}
                        {...(cooperativaSeleccionada
                          ? { cooperativaNombre: cooperativaSeleccionada.nombre }
                          : {})}
                        paginaInicial={1}
                        urlBaseApi={urlBaseApi}
                        habilitarCarrito
                        marcaRecarga={marcaRecargaCatalogo}
                      />
                    </>
                  ) : null}
                </div>

                <CarritoCompras
                  urlBaseApi={urlBaseApi}
                  onCompraConfirmada={() => setMarcaRecargaCatalogo((n) => n + 1)}
                  onIrAMisPedidos={() => setVistaComprador('pedidos')}
                />
              </div>
            )}
          </>
        )}
      </main>

      <footer className={estilos['piePagina'] ?? 'piePagina'}>
        <div className={estilos['contenedorPie'] ?? 'contenedorPie'}>
          <span>© 2026 Feria Andina · Mercado Cooperativo Regional</span>
          <span>Comercio Justo · Quebrada, Puna y Valles Calchaquíes</span>
        </div>
      </footer>
    </div>
  );
}

export function AplicacionCatalogo() {
  return (
    <ProveedoresCliente>
      <ContenidoFeriaAndina />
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
