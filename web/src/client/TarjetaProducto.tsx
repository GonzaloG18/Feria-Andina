'use client';

import type { ProductoCatalogo } from '../types/dominio';
import estilos from './TarjetaProducto.module.css';

export interface TarjetaProductoProps {
  readonly producto: ProductoCatalogo;
  readonly cooperativaNombre?: string;
  readonly cooperativaRegion?: string;
  readonly descripcion?: string;
  readonly cantidadEnCarrito?: number;
  readonly onAgregarAlCarrito?: (producto: ProductoCatalogo) => void;
  readonly onIncrementarEnCarrito?: (productoId: string) => void;
  readonly onDisminuirEnCarrito?: (productoId: string) => void;
}

const formateadorNumeroArs = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/**
 * Formatea un monto numérico en pesos argentinos anteponiendo el símbolo `$`.
 */
export function formatearPrecioPesosArgentinos(precio: number): string {
  return `$${formateadorNumeroArs.format(precio)}`;
}

/**
 * Tarjeta presentacional tipada para mostrar un producto del catálogo de una cooperativa
 * y permitir su gestión directa en el carrito de compras.
 */
export function TarjetaProducto({
  producto,
  cooperativaNombre,
  cooperativaRegion,
  descripcion,
  cantidadEnCarrito = 0,
  onAgregarAlCarrito,
  onIncrementarEnCarrito,
  onDisminuirEnCarrito,
}: TarjetaProductoProps) {
  const agotado = producto.stock === 0;
  const claseEtiqueta = agotado
    ? (estilos['etiquetaSinStock'] ?? 'etiquetaSinStock')
    : (estilos['etiquetaStock'] ?? 'etiquetaStock');

  const mostrarAccionesCompra = Boolean(onAgregarAlCarrito);
  const textoOrigen = cooperativaNombre
    ? cooperativaRegion
      ? `${cooperativaNombre} · ${cooperativaRegion}`
      : cooperativaNombre
    : 'Origen Regional';

  return (
    <article className={estilos['tarjeta'] ?? 'tarjeta'}>
      <div className={estilos['franjaSuperior'] ?? 'franjaSuperior'}>
        <span className={estilos['selloOrigen'] ?? 'selloOrigen'}>{textoOrigen}</span>
        {agotado ? (
          <span className={estilos['selloAgotado'] ?? 'selloAgotado'}>Agotado</span>
        ) : null}
      </div>

      <div className={estilos['encabezado'] ?? 'encabezado'}>
        <h3 className={estilos['nombre'] ?? 'nombre'}>{producto.nombre}</h3>
        {descripcion ? (
          <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b', lineHeight: 1.4 }}>
            {descripcion}
          </p>
        ) : null}
        <span className={claseEtiqueta}>
          {agotado ? 'Sin stock' : `Stock disponible: ${producto.stock}`}
        </span>
      </div>

      <div className={estilos['pie'] ?? 'pie'}>
        <div className={estilos['filaPrecioStock'] ?? 'filaPrecioStock'}>
          <p className={estilos['precio'] ?? 'precio'}>
            {formatearPrecioPesosArgentinos(producto.precio)}
          </p>
        </div>

        {mostrarAccionesCompra ? (
          agotado ? (
            <button
              type="button"
              disabled
              className={estilos['botonAgregar'] ?? 'botonAgregar'}
            >
              No disponible
            </button>
          ) : cantidadEnCarrito > 0 && onIncrementarEnCarrito && onDisminuirEnCarrito ? (
            <div className={estilos['controlEnCarrito'] ?? 'controlEnCarrito'}>
              <button
                type="button"
                className={estilos['botonPaso'] ?? 'botonPaso'}
                aria-label={`Quitar una unidad de ${producto.nombre}`}
                onClick={() => onDisminuirEnCarrito(producto.id)}
              >
                −
              </button>
              <span className={estilos['cantidadActiva'] ?? 'cantidadActiva'}>
                {cantidadEnCarrito} en carrito
              </span>
              <button
                type="button"
                className={estilos['botonPaso'] ?? 'botonPaso'}
                aria-label={`Agregar una unidad más de ${producto.nombre}`}
                disabled={cantidadEnCarrito >= producto.stock}
                onClick={() => onIncrementarEnCarrito(producto.id)}
              >
                +
              </button>
            </div>
          ) : (
            <button
              type="button"
              className={estilos['botonAgregar'] ?? 'botonAgregar'}
              onClick={() => onAgregarAlCarrito?.(producto)}
            >
              Agregar al carrito
            </button>
          )
        ) : null}
      </div>
    </article>
  );
}
