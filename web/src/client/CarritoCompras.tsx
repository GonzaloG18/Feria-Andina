'use client';

import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  calcularSubtotalLineaCarrito,
  calcularTotalCarrito,
  calcularUnidadesCarrito,
  confirmarCompraCarrito,
  disminuirCantidadCarrito,
  incrementarCantidadCarrito,
  limpiarAvisoCompra,
  quitarProductoDelCarrito,
  vaciarCarrito,
} from '../store/slices/carritoSlice';
import estilos from './FeriaAndinaApp.module.css';
import { formatearPrecioPesosArgentinos } from './TarjetaProducto';

export interface CarritoComprasProps {
  readonly urlBaseApi?: string;
  readonly onCompraConfirmada?: () => void;
  readonly onIrAMisPedidos?: () => void;
}

/**
 * Panel interactivo del carrito de compras con controles `+` y `−`, límite por stock,
 * recálculo en vivo de subtotales/total en pesos argentinos y confirmación segura con JWT.
 */
export function CarritoCompras({
  urlBaseApi,
  onCompraConfirmada,
  onIrAMisPedidos,
}: CarritoComprasProps) {
  const dispatch = useAppDispatch();
  const { items, cooperativaNombre, estadoCompra, errorCompra, ultimoPedidoConfirmado } =
    useAppSelector((state) => state.carrito);
  const token = useAppSelector((state) => state.sesion.token);
  const rolUsuario = useAppSelector((state) => state.sesion.usuario?.rol);

  const unidadesTotales = calcularUnidadesCarrito(items);
  const montoTotal = calcularTotalCarrito(items);

  const manejarConfirmarCompra = async (): Promise<void> => {
    if (!token) {
      return;
    }
    const accion = await dispatch(
      confirmarCompraCarrito({
        tokenBearer: token,
        ...(urlBaseApi ? { urlBaseApi } : {}),
      }),
    );
    if (confirmarCompraCarrito.fulfilled.match(accion)) {
      onCompraConfirmada?.();
    }
  };

  return (
    <aside
      className={estilos['panelCarrito'] ?? 'panelCarrito'}
      aria-label="Carrito de compras"
    >
      <div className={estilos['encabezadoCarrito'] ?? 'encabezadoCarrito'}>
        <div>
          <h2 className={estilos['tituloCarrito'] ?? 'tituloCarrito'}>Mi carrito</h2>
          {cooperativaNombre ? (
            <span className={estilos['metaItemCarrito'] ?? 'metaItemCarrito'}>
              Cooperativa: {cooperativaNombre}
            </span>
          ) : null}
        </div>
        <span className={estilos['contadorCarrito'] ?? 'contadorCarrito'}>
          {unidadesTotales} {unidadesTotales === 1 ? 'unidad' : 'unidades'}
        </span>
      </div>

      {estadoCompra === 'succeeded' && ultimoPedidoConfirmado ? (
        <div role="status" className={estilos['alertaExito'] ?? 'alertaExito'}>
          <p style={{ margin: '0 0 0.45rem' }}>
            Compra confirmada por{' '}
            <strong>{formatearPrecioPesosArgentinos(ultimoPedidoConfirmado.total)}</strong> (Pedido{' '}
            <code>{ultimoPedidoConfirmado.id.slice(0, 8)}</code>).
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {onIrAMisPedidos ? (
              <button
                type="button"
                className={estilos['botonAccionChico'] ?? 'botonAccionChico'}
                onClick={() => {
                  dispatch(limpiarAvisoCompra());
                  onIrAMisPedidos();
                }}
              >
                Ver en Mis pedidos
              </button>
            ) : null}
            <button
              type="button"
              className={estilos['botonAccionChico'] ?? 'botonAccionChico'}
              onClick={() => dispatch(limpiarAvisoCompra())}
            >
              Cerrar aviso
            </button>
          </div>
        </div>
      ) : null}

      {errorCompra ? (
        <div role="alert" className={estilos['alertaError'] ?? 'alertaError'}>
          {errorCompra}
        </div>
      ) : null}

      {items.length === 0 ? (
        <p style={{ margin: '0.35rem 0', color: '#64748b', fontSize: '0.9rem' }}>
          Tu carrito está vacío. Selecciona productos con stock disponible para calcular tu pedido en
          vivo.
        </p>
      ) : (
        <>
          <ul className={estilos['listaItemsCarrito'] ?? 'listaItemsCarrito'}>
            {items.map((item) => {
              const subtotal = calcularSubtotalLineaCarrito(item);
              const enTopeStock = item.cantidad >= item.stockDisponible;
              return (
                <li
                  key={item.productoId}
                  className={estilos['filaItemCarrito'] ?? 'filaItemCarrito'}
                >
                  <div className={estilos['filaSuperiorItem'] ?? 'filaSuperiorItem'}>
                    <div>
                      <span className={estilos['nombreItemCarrito'] ?? 'nombreItemCarrito'}>
                        {item.nombre}
                      </span>
                      <div className={estilos['metaItemCarrito'] ?? 'metaItemCarrito'}>
                        {formatearPrecioPesosArgentinos(item.precioUnitario)} c/u · máx.{' '}
                        {item.stockDisponible}
                      </div>
                    </div>
                    <button
                      type="button"
                      className={estilos['botonQuitarLinea'] ?? 'botonQuitarLinea'}
                      aria-label={`Eliminar ${item.nombre} del carrito`}
                      onClick={() => dispatch(quitarProductoDelCarrito(item.productoId))}
                    >
                      Quitar
                    </button>
                  </div>

                  <div className={estilos['filaControlesItem'] ?? 'filaControlesItem'}>
                    <div className={estilos['grupoStepperCarrito'] ?? 'grupoStepperCarrito'}>
                      <button
                        type="button"
                        className={estilos['botonStepper'] ?? 'botonStepper'}
                        aria-label={`Restar unidad de ${item.nombre}`}
                        onClick={() => dispatch(disminuirCantidadCarrito(item.productoId))}
                      >
                        −
                      </button>
                      <span
                        className={estilos['valorCantidadCarrito'] ?? 'valorCantidadCarrito'}
                        aria-label={`Cantidad de ${item.nombre}`}
                      >
                        {item.cantidad}
                      </span>
                      <button
                        type="button"
                        className={estilos['botonStepper'] ?? 'botonStepper'}
                        aria-label={`Sumar unidad de ${item.nombre}`}
                        disabled={enTopeStock}
                        onClick={() => dispatch(incrementarCantidadCarrito(item.productoId))}
                      >
                        +
                      </button>
                    </div>

                    <span className={estilos['subtotalLineaCarrito'] ?? 'subtotalLineaCarrito'}>
                      {formatearPrecioPesosArgentinos(subtotal)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className={estilos['resumenTotalCarrito'] ?? 'resumenTotalCarrito'}>
            <span className={estilos['etiquetaTotal'] ?? 'etiquetaTotal'}>Total del carrito</span>
            <span className={estilos['montoTotal'] ?? 'montoTotal'}>
              {formatearPrecioPesosArgentinos(montoTotal)}
            </span>
          </div>

          <div className={estilos['accionesCarrito'] ?? 'accionesCarrito'}>
            <button
              type="button"
              className={estilos['botonPrimario'] ?? 'botonPrimario'}
              disabled={
                estadoCompra === 'submitting' ||
                !token ||
                (rolUsuario !== 'comprador' && rolUsuario !== 'administrador')
              }
              onClick={() => {
                void manejarConfirmarCompra();
              }}
            >
              {estadoCompra === 'submitting' ? 'Procesando compra...' : 'Confirmar pedido'}
            </button>

            <button
              type="button"
              className={estilos['botonSecundario'] ?? 'botonSecundario'}
              disabled={estadoCompra === 'submitting'}
              onClick={() => dispatch(vaciarCarrito())}
            >
              Vaciar carrito
            </button>
          </div>
        </>
      )}
    </aside>
  );
}
