'use client';

import { useCallback, useEffect, useState } from 'react';
import { ErrorHttp } from '../services/httpCliente';
import { actualizarEstadoPedido, listarPedidos } from '../services/pedidoService';
import { useAppSelector } from '../store/hooks';
import type { EstadoPedido, Pedido } from '../types/dominio';
import estilos from './FeriaAndinaApp.module.css';
import { formatearPrecioPesosArgentinos } from './TarjetaProducto';

export interface VistaMisPedidosProps {
  readonly urlBaseApi?: string;
}

const ETIQUETA_ESTADO: Readonly<Record<EstadoPedido, string>> = {
  pendiente: 'Recibido',
  confirmado: 'Preparado',
  enviado: 'En camino',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};

function obtenerClaseEstado(estado: EstadoPedido): string {
  switch (estado) {
    case 'pendiente':
      return `${estilos['insigniaEstado'] ?? ''} ${estilos['estadoPendiente'] ?? ''}`.trim();
    case 'confirmado':
      return `${estilos['insigniaEstado'] ?? ''} ${estilos['estadoConfirmado'] ?? ''}`.trim();
    case 'enviado':
      return `${estilos['insigniaEstado'] ?? ''} ${estilos['estadoEnviado'] ?? ''}`.trim();
    case 'entregado':
      return `${estilos['insigniaEstado'] ?? ''} ${estilos['estadoEntregado'] ?? ''}`.trim();
    case 'cancelado':
      return `${estilos['insigniaEstado'] ?? ''} ${estilos['estadoCancelado'] ?? ''}`.trim();
  }
}

export function VistaMisPedidos({ urlBaseApi }: VistaMisPedidosProps) {
  const token = useAppSelector((state) => state.sesion.token);
  const nombreUsuario = useAppSelector((state) => state.sesion.usuario?.nombre ?? 'Comprador');

  const [pedidos, setPedidos] = useState<readonly Pedido[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelandoId, setCancelandoId] = useState<string | null>(null);

  const cargarListado = useCallback(
    async (signal?: AbortSignal): Promise<void> => {
      if (!token) {
        return;
      }
      setCargando(true);
      setError(null);
      try {
        const lista = await listarPedidos(token, urlBaseApi, signal);
        setPedidos(lista);
      } catch (err: unknown) {
        if (signal?.aborted) {
          return;
        }
        setError(
          err instanceof ErrorHttp ? err.message : 'No se pudieron consultar tus pedidos.',
        );
      } finally {
        if (!signal?.aborted) {
          setCargando(false);
        }
      }
    },
    [token, urlBaseApi],
  );

  useEffect(() => {
    const controlador = new AbortController();
    void cargarListado(controlador.signal);
    return () => {
      controlador.abort();
    };
  }, [cargarListado]);

  const manejarCancelar = async (pedidoId: string): Promise<void> => {
    if (!token) {
      return;
    }
    setCancelandoId(pedidoId);
    setError(null);
    try {
      await actualizarEstadoPedido(pedidoId, 'cancelado', token, urlBaseApi);
      await cargarListado();
    } catch (err: unknown) {
      setError(err instanceof ErrorHttp ? err.message : 'No se pudo cancelar el pedido.');
    } finally {
      setCancelandoId(null);
    }
  };

  if (cargando) {
    return (
      <div role="status" className={estilos['tarjetaAcceso'] ?? 'tarjetaAcceso'}>
        Cargando historial de pedidos...
      </div>
    );
  }

  return (
    <section aria-label="Mis pedidos">
      {error ? (
        <div
          role="alert"
          className={estilos['alertaError'] ?? 'alertaError'}
          style={{ marginBottom: '1rem' }}
        >
          {error}
        </div>
      ) : null}

      {pedidos.length === 0 ? (
        <div className={estilos['tarjetaAcceso'] ?? 'tarjetaAcceso'}>
          <p style={{ margin: 0, color: '#64748b' }}>
            Aún no registras pedidos. Agrega productos desde el catálogo para realizar tu primera
            compra.
          </p>
        </div>
      ) : (
        <div className={estilos['grillaPedidos'] ?? 'grillaPedidos'}>
          {pedidos.map((pedido) => {
            const resumenItems =
              pedido.items.length > 0
                ? pedido.items
                    .map(
                      (item) =>
                        `${item.nombreProducto ?? item.productoId.slice(0, 8)} ×${item.cantidad}`,
                    )
                    .join(', ')
                : 'Detalle registrado';

            return (
              <article
                key={pedido.id}
                className={estilos['tarjetaPedido'] ?? 'tarjetaPedido'}
              >
                <div className={estilos['cabeceraPedido'] ?? 'cabeceraPedido'}>
                  <div>
                    <h3 className={estilos['tituloPedido'] ?? 'tituloPedido'}>
                      Pedido #{pedido.id.slice(0, 8)} · {pedido.nombreComprador ?? nombreUsuario}
                    </h3>
                    {pedido.nombreCooperativa ? (
                      <span className={estilos['metaItemCarrito'] ?? 'metaItemCarrito'}>
                        {pedido.nombreCooperativa}
                      </span>
                    ) : null}
                  </div>
                  <span className={obtenerClaseEstado(pedido.estado)}>
                    {ETIQUETA_ESTADO[pedido.estado]}
                  </span>
                </div>

                <p style={{ margin: 0, fontSize: '0.88rem', color: '#334155', lineHeight: 1.45 }}>
                  <strong>Total: {formatearPrecioPesosArgentinos(pedido.total)}</strong> ·{' '}
                  {resumenItems}
                </p>

                {pedido.estado === 'pendiente' ? (
                  <div style={{ marginTop: '0.25rem' }}>
                    <button
                      type="button"
                      disabled={cancelandoId === pedido.id}
                      className={estilos['botonPeligroChico'] ?? 'botonPeligroChico'}
                      onClick={() => {
                        void manejarCancelar(pedido.id);
                      }}
                    >
                      {cancelandoId === pedido.id
                        ? 'Cancelando...'
                        : 'Cancelar pedido y restituir stock'}
                    </button>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
