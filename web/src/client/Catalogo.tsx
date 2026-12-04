'use client';

import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { obtenerCatalogoProductos } from '../store/slices/catalogoSlice';
import estilos from './Catalogo.module.css';
import { TarjetaProducto } from './TarjetaProducto';

export interface CatalogoProps {
  readonly cooperativaId: number;
  readonly paginaInicial?: number;
  readonly urlBaseApi?: string;
}

const TAMANO_PAGINA_CATALOGO = 20;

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
  const { productos, paginaActual, estado, error } = useAppSelector((state) => state.catalogo);

  useEffect(() => {
    const peticion = dispatch(
      obtenerCatalogoProductos({
        cooperativaId,
        pagina: paginaInicial,
        ...(urlBaseApi ? { urlBaseApi } : {}),
      }),
    );
    // Cancela la petición en curso si cambia la cooperativa o se desmonta el componente,
    // evitando que una respuesta vieja pise el estado de la cooperativa actual.
    return () => {
      peticion.abort();
    };
  }, [cooperativaId, dispatch, paginaInicial, urlBaseApi]);

  const irAPagina = (nuevaPagina: number): void => {
    if (nuevaPagina < 1) {
      return;
    }
    void dispatch(
      obtenerCatalogoProductos({
        cooperativaId,
        pagina: nuevaPagina,
        ...(urlBaseApi ? { urlBaseApi } : {}),
      }),
    );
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

  if (productos.length === 0) {
    return (
      <div className={estilos['mensajeEstado'] ?? 'mensajeEstado'}>
        No hay productos disponibles para esta cooperativa en la página {paginaActual}.
      </div>
    );
  }

  const hayPosibleSiguientePagina = productos.length >= TAMANO_PAGINA_CATALOGO;

  return (
    <section className={estilos['contenedor'] ?? 'contenedor'} aria-label="Catálogo de productos">
      <div className={estilos['grilla'] ?? 'grilla'}>
        {productos.map((producto) => (
          <TarjetaProducto key={producto.id} producto={producto} />
        ))}
      </div>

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
          disabled={!hayPosibleSiguientePagina}
          onClick={() => irAPagina(paginaActual + 1)}
        >
          Siguiente
        </button>
      </nav>
    </section>
  );
}
