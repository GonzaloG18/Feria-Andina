'use client';

import type { ProductoCatalogo } from '../types/dominio';
import estilos from './TarjetaProducto.module.css';

export interface TarjetaProductoProps {
  readonly producto: ProductoCatalogo;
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
 * Tarjeta presentacional tipada para mostrar un producto del catálogo de una cooperativa.
 */
export function TarjetaProducto({ producto }: TarjetaProductoProps) {
  const agotado = producto.stock === 0;
  const claseEtiqueta = agotado
    ? (estilos['etiquetaSinStock'] ?? 'etiquetaSinStock')
    : (estilos['etiquetaStock'] ?? 'etiquetaStock');

  return (
    <article className={estilos['tarjeta'] ?? 'tarjeta'}>
      <div className={estilos['encabezado'] ?? 'encabezado'}>
        <h3 className={estilos['nombre'] ?? 'nombre'}>{producto.nombre}</h3>
        <span className={claseEtiqueta}>
          {agotado ? 'Sin stock' : `Stock disponible: ${producto.stock}`}
        </span>
      </div>
      <div className={estilos['pie'] ?? 'pie'}>
        <p className={estilos['precio'] ?? 'precio'}>
          {formatearPrecioPesosArgentinos(producto.precio)}
        </p>
      </div>
    </article>
  );
}
