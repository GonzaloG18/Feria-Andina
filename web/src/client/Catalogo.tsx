'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { obtenerCatalogoProductos } from '../store/slices/catalogoSlice';
import estilos from './Catalogo.module.css';
import { TarjetaProducto } from './TarjetaProducto';

export interface CatalogoProps {
  readonly cooperativaId: string;
  readonly paginaInicial?: number;
  readonly urlBaseApi?: string;
}

interface PeticionAbortable {
  abort: () => void;
}

/**
 * Vista interactiva del catálogo paginado de una cooperativa.
 * Consume estado y despacha acciones exclusivamente mediante `useAppSelector` y `useAppDispatch`.
 */
export function Catalogo({
  cooperativaId,
  paginaInicial = 1,
  urlBaseApi,
}: CatalogoProps) {
  const dispatch = useAppDispatch();
  const { productos, paginaActual, haySiguiente, estado, error } = useAppSelector(
    (state) => state.catalogo,
  );
  const peticionActivaRef = useRef<PeticionAbortable | null>(null);

  const solicitarPagina = useCallback(
    (paginaDestino: number): PeticionAbortable => {
      peticionActivaRef.current?.abort();
      const nuevaPeticion = dispatch(
        obtenerCatalogoProductos({
          cooperativaId,
          pagina: paginaDestino,
          ...(urlBaseApi ? { urlBaseApi } : {}),
        }),
      );
      peticionActivaRef.current = nuevaPeticion;
      return nuevaPeticion;
    },
    [cooperativaId, dispatch, urlBaseApi],
  );

  useEffect(() => {
    const peticion = solicitarPagina(paginaInicial);
    return () => {
      peticion.abort();
      if (peticionActivaRef.current === peticion) {
        peticionActivaRef.current = null;
      }
    };
  }, [paginaInicial, solicitarPagina]);

  const irAPagina = (nuevaPagina: number): void => {
    if (nuevaPagina < 1) {
      return;
    }
    solicitarPagina(nuevaPagina);
  };

  if (estado === 'loading' || estado === 'idle') {
    return (
      <div role="status" className={estilos['mensajeEstado'] ?? 'mensajeEstado'}>
        Cargando catálogo de productos...
      </div>
    );
  }

  if (estado === 'failed') {
    return (
      <div role="alert" className={estilos['mensajeError'] ?? 'mensajeError'}>
        <p>{error ?? 'Ocurrió un error al consultar el catálogo.'}</p>
        <button
          type="button"
          className={estilos['boton'] ?? 'boton'}
          onClick={() => irAPagina(paginaActual)}
        >
          Reintentar
        </button>
      </div>
    );
  }

  const controlesPaginacion = (
    <nav className={estilos['paginacion'] ?? 'paginacion'} aria-label="Paginación del catálogo">
      <button
        type="button"
        className={estilos['boton'] ?? 'boton'}
        disabled={paginaActual <= 1}
        onClick={() => irAPagina(paginaActual - 1)}
      >
        Anterior
      </button>
      <span className={estilos['indicadorPagina'] ?? 'indicadorPagina'}>
        Página {paginaActual}
      </span>
      <button
        type="button"
        className={estilos['boton'] ?? 'boton'}
        disabled={!haySiguiente}
        onClick={() => irAPagina(paginaActual + 1)}
      >
        Siguiente
      </button>
    </nav>
  );

  if (productos.length === 0) {
    return (
      <section className={estilos['contenedor'] ?? 'contenedor'} aria-label="Catálogo de productos">
        <div className={estilos['mensajeEstado'] ?? 'mensajeEstado'}>
          No hay productos disponibles para esta cooperativa en la página {paginaActual}.
        </div>
        {paginaActual > 1 ? controlesPaginacion : null}
      </section>
    );
  }

  return (
    <section className={estilos['contenedor'] ?? 'contenedor'} aria-label="Catálogo de productos">
      <div className={estilos['grilla'] ?? 'grilla'}>
        {productos.map((producto) => (
          <TarjetaProducto key={producto.id} producto={producto} />
        ))}
      </div>

      {controlesPaginacion}
    </section>
  );
}
