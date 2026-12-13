'use client';

import { useEffect, useState } from 'react';
import { ErrorHttp } from '../services/httpCliente';
import { buscarProductosGlobal } from '../services/productoService';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  agregarProductoAlCarrito,
  disminuirCantidadCarrito,
  incrementarCantidadCarrito,
} from '../store/slices/carritoSlice';
import type {
  Cooperativa,
  ProductoBusquedaCooperativa,
  ResumenCooperativaBusqueda,
} from '../types/dominio';
import estilosCatalogo from './Catalogo.module.css';
import estilos from './FeriaAndinaApp.module.css';
import { TarjetaProducto } from './TarjetaProducto';

export interface BuscadorProductosProps {
  readonly cooperativas: readonly Cooperativa[];
  readonly urlBaseApi?: string;
  readonly marcaRecarga?: number;
  readonly onCambioModoBusqueda?: (activo: boolean) => void;
}

/**
 * Buscador transversal de productos: filtra por texto, indica qué cooperativas tienen
 * ese producto y si cuentan con stock disponible, permitiendo agregarlo directo al carrito.
 */
export function BuscadorProductos({
  cooperativas,
  urlBaseApi,
  marcaRecarga = 0,
  onCambioModoBusqueda,
}: BuscadorProductosProps) {
  const dispatch = useAppDispatch();
  const itemsCarrito = useAppSelector((state) => state.carrito.items);
  const cooperativaCarrito = useAppSelector((state) => state.carrito.cooperativaId);

  const [texto, setTexto] = useState<string>('');
  const [cooperativaFiltro, setCooperativaFiltro] = useState<string>('');
  const [soloConStock, setSoloConStock] = useState<boolean>(false);
  const [pagina, setPagina] = useState<number>(1);

  const [resultados, setResultados] = useState<readonly ProductoBusquedaCooperativa[]>([]);
  const [cooperativasConProducto, setCooperativasConProducto] = useState<
    readonly ResumenCooperativaBusqueda[]
  >([]);
  const [haySiguiente, setHaySiguiente] = useState<boolean>(false);
  const [cargando, setCargando] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const busquedaActiva =
    texto.trim().length > 0 || soloConStock || cooperativaFiltro.trim().length > 0;

  useEffect(() => {
    onCambioModoBusqueda?.(busquedaActiva);
  }, [busquedaActiva, onCambioModoBusqueda]);

  useEffect(() => {
    if (!busquedaActiva) {
      setResultados([]);
      setCooperativasConProducto([]);
      setHaySiguiente(false);
      setError(null);
      setCargando(false);
      return;
    }

    const controlador = new AbortController();
    const temporizador = window.setTimeout(() => {
      setCargando(true);
      setError(null);

      void buscarProductosGlobal(
        {
          texto,
          ...(cooperativaFiltro ? { cooperativaId: cooperativaFiltro } : {}),
          soloConStock,
          pagina,
        },
        urlBaseApi,
        controlador.signal,
      )
        .then((respuesta) => {
          setResultados(respuesta.productos);
          setCooperativasConProducto(respuesta.cooperativasConProducto);
          setHaySiguiente(respuesta.paginacion.haySiguiente);
        })
        .catch((err: unknown) => {
          if (controlador.signal.aborted) {
            return;
          }
          setError(
            err instanceof ErrorHttp
              ? err.message
              : 'No se pudo completar la búsqueda de productos.',
          );
        })
        .finally(() => {
          if (!controlador.signal.aborted) {
            setCargando(false);
          }
        });
    }, 180);

    return () => {
      window.clearTimeout(temporizador);
      controlador.abort();
    };
  }, [busquedaActiva, cooperativaFiltro, marcaRecarga, pagina, soloConStock, texto, urlBaseApi]);

  const limpiarFiltros = (): void => {
    setTexto('');
    setCooperativaFiltro('');
    setSoloConStock(false);
    setPagina(1);
  };

  const cantidadesEnCarrito = new Map<string, number>();
  for (const item of itemsCarrito) {
    cantidadesEnCarrito.set(item.productoId, item.cantidad);
  }

  return (
    <div>
      <section
        className={estilos['cajaBuscador'] ?? 'cajaBuscador'}
        aria-label="Buscador de productos"
      >
        <div className={estilos['filaControlesBuscador'] ?? 'filaControlesBuscador'}>
          <input
            type="search"
            aria-label="Buscar producto"
            placeholder="Buscar producto (ej. quinua, miel, harina, bufanda, té...)"
            className={estilos['entradaTexto'] ?? 'entradaTexto'}
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setPagina(1);
            }}
          />

          <select
            aria-label="Filtrar búsqueda por cooperativa"
            className={estilos['entradaTexto'] ?? 'entradaTexto'}
            value={cooperativaFiltro}
            onChange={(e) => {
              setCooperativaFiltro(e.target.value);
              setPagina(1);
            }}
          >
            <option value="">Todas las cooperativas</option>
            {cooperativas.map((coop) => (
              <option key={coop.id} value={coop.id}>
                {coop.nombre} ({coop.region})
              </option>
            ))}
          </select>

          <button
            type="button"
            aria-pressed={soloConStock}
            className={
              soloConStock
                ? (estilos['botonFiltroStockActivo'] ?? 'botonFiltroStockActivo')
                : (estilos['botonFiltroStock'] ?? 'botonFiltroStock')
            }
            onClick={() => {
              setSoloConStock((prev) => !prev);
              setPagina(1);
            }}
          >
            {soloConStock ? '✓ Solo en stock' : 'Solo en stock'}
          </button>

          {busquedaActiva ? (
            <button
              type="button"
              className={estilos['botonSecundario'] ?? 'botonSecundario'}
              onClick={limpiarFiltros}
            >
              Limpiar
            </button>
          ) : null}
        </div>

        {busquedaActiva && !cargando && cooperativasConProducto.length > 0 ? (
          <div
            className={
              estilos['bandaCooperativasResultado'] ?? 'bandaCooperativasResultado'
            }
          >
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b' }}>
              Disponible en:
            </span>
            <button
              type="button"
              className={
                cooperativaFiltro === ''
                  ? (estilos['chipCoopResultadoActiva'] ?? 'chipCoopResultadoActiva')
                  : (estilos['chipCoopResultado'] ?? 'chipCoopResultado')
              }
              onClick={() => {
                setCooperativaFiltro('');
                setPagina(1);
              }}
            >
              Todas ({cooperativasConProducto.length})
            </button>
            {cooperativasConProducto.map((resumen) => {
              const activa = cooperativaFiltro === resumen.cooperativaId;
              const estadoStockTexto =
                resumen.disponiblesEnStock > 0
                  ? `${resumen.disponiblesEnStock} en stock`
                  : 'Sin stock';
              return (
                <button
                  key={resumen.cooperativaId}
                  type="button"
                  className={
                    activa
                      ? (estilos['chipCoopResultadoActiva'] ?? 'chipCoopResultadoActiva')
                      : (estilos['chipCoopResultado'] ?? 'chipCoopResultado')
                  }
                  onClick={() => {
                    setCooperativaFiltro(activa ? '' : resumen.cooperativaId);
                    setPagina(1);
                  }}
                >
                  {resumen.cooperativaNombre} ({resumen.cooperativaRegion}) · {estadoStockTexto}
                </button>
              );
            })}
          </div>
        ) : null}
      </section>

      {busquedaActiva ? (
        <section
          className={estilosCatalogo['contenedor'] ?? 'contenedor'}
          aria-label="Resultados de búsqueda"
        >
          {error ? (
            <div role="alert" className={estilos['alertaError'] ?? 'alertaError'}>
              {error}
            </div>
          ) : cargando ? (
            <div
              role="status"
              className={estilosCatalogo['mensajeEstado'] ?? 'mensajeEstado'}
            >
              Buscando productos en las cooperativas...
            </div>
          ) : resultados.length === 0 ? (
            <div className={estilosCatalogo['mensajeEstado'] ?? 'mensajeEstado'}>
              No encontramos productos que coincidan con tu búsqueda
              {soloConStock ? ' con stock disponible' : ''}. Probá con otro término o quitá algún
              filtro.
            </div>
          ) : (
            <>
              <div className={estilosCatalogo['grilla'] ?? 'grilla'}>
                {resultados.map((prod) => {
                  const cantActual =
                    cooperativaCarrito === prod.cooperativaId
                      ? (cantidadesEnCarrito.get(prod.id) ?? 0)
                      : 0;
                  return (
                    <TarjetaProducto
                      key={prod.id}
                      producto={prod}
                      cooperativaNombre={prod.cooperativaNombre}
                      cooperativaRegion={prod.cooperativaRegion}
                      descripcion={prod.descripcion}
                      cantidadEnCarrito={cantActual}
                      onAgregarAlCarrito={() =>
                        dispatch(
                          agregarProductoAlCarrito({
                            producto: prod,
                            cooperativaNombre: prod.cooperativaNombre,
                          }),
                        )
                      }
                      onIncrementarEnCarrito={(id) => dispatch(incrementarCantidadCarrito(id))}
                      onDisminuirEnCarrito={(id) => dispatch(disminuirCantidadCarrito(id))}
                    />
                  );
                })}
              </div>

              {pagina > 1 || haySiguiente ? (
                <nav
                  className={estilosCatalogo['paginacion'] ?? 'paginacion'}
                  aria-label="Paginación de búsqueda"
                >
                  <button
                    type="button"
                    className={estilosCatalogo['boton'] ?? 'boton'}
                    disabled={pagina <= 1}
                    onClick={() => setPagina((p) => Math.max(1, p - 1))}
                  >
                    Anterior
                  </button>
                  <span
                    className={estilosCatalogo['indicadorPagina'] ?? 'indicadorPagina'}
                  >
                    Página {pagina}
                  </span>
                  <button
                    type="button"
                    className={estilosCatalogo['boton'] ?? 'boton'}
                    disabled={!haySiguiente}
                    onClick={() => setPagina((p) => p + 1)}
                  >
                    Siguiente
                  </button>
                </nav>
              ) : null}
            </>
          )}
        </section>
      ) : null}
    </div>
  );
}
