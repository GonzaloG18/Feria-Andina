'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ErrorHttp } from '../services/httpCliente';
import {
  actualizarEstadoPedido,
  listarPedidos,
  obtenerResumenVentas,
} from '../services/pedidoService';
import {
  actualizarProductoCooperativa,
  eliminarProductoCooperativa,
  obtenerCatalogoPaginado,
  publicarProductoCooperativa,
} from '../services/productoService';
import { useAppSelector } from '../store/hooks';
import type {
  EstadoPedido,
  Pedido,
  ProductoCatalogo,
  ResumenVentasCooperativa,
} from '../types/dominio';
import estilos from './FeriaAndinaApp.module.css';
import { formatearPrecioPesosArgentinos } from './TarjetaProducto';

export interface PanelCooperativaProps {
  readonly urlBaseApi?: string;
}

type PestanaCooperativa = 'productos' | 'pedidos' | 'ventas';

const ETIQUETA_ESTADO_COOP: Readonly<Record<EstadoPedido, string>> = {
  pendiente: 'Pendiente',
  confirmado: 'Confirmado',
  enviado: 'Enviado',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};

export function PanelCooperativa({ urlBaseApi }: PanelCooperativaProps) {
  const token = useAppSelector((state) => state.sesion.token);
  const usuario = useAppSelector((state) => state.sesion.usuario);
  const cooperativaId = usuario?.cooperativaId ?? '';

  const [pestana, setPestana] = useState<PestanaCooperativa>('productos');
  const [productos, setProductos] = useState<readonly ProductoCatalogo[]>([]);
  const [pedidosRecibidos, setPedidosRecibidos] = useState<readonly Pedido[]>([]);
  const [resumenVentas, setResumenVentas] = useState<ResumenVentasCooperativa | null>(null);
  const [cargando, setCargando] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Formulario Nuevo Producto
  const [nuevoNombre, setNuevoNombre] = useState<string>('');
  const [nuevoPrecio, setNuevoPrecio] = useState<string>('');
  const [nuevoStock, setNuevoStock] = useState<string>('');
  const [nuevaUnidad, setNuevaUnidad] = useState<string>('unidad');
  const [operandoId, setOperandoId] = useState<string | null>(null);

  const cargarProductosPropios = useCallback(
    async (signal?: AbortSignal): Promise<void> => {
      if (!cooperativaId) {
        return;
      }
      setCargando(true);
      setError(null);
      try {
        const respuesta = await obtenerCatalogoPaginado(cooperativaId, 1, urlBaseApi, signal);
        setProductos(respuesta.productos);
      } catch (err: unknown) {
        if (signal?.aborted) return;
        setError(err instanceof ErrorHttp ? err.message : 'Error al cargar productos.');
      } finally {
        if (!signal?.aborted) setCargando(false);
      }
    },
    [cooperativaId, urlBaseApi],
  );

  const cargarPedidosCooperativa = useCallback(
    async (signal?: AbortSignal): Promise<void> => {
      if (!token) return;
      setCargando(true);
      setError(null);
      try {
        const lista = await listarPedidos(token, urlBaseApi, signal);
        setPedidosRecibidos(lista);
      } catch (err: unknown) {
        if (signal?.aborted) return;
        setError(err instanceof ErrorHttp ? err.message : 'Error al cargar pedidos recibidos.');
      } finally {
        if (!signal?.aborted) setCargando(false);
      }
    },
    [token, urlBaseApi],
  );

  const cargarMetricasVentas = useCallback(
    async (signal?: AbortSignal): Promise<void> => {
      if (!token) return;
      setCargando(true);
      setError(null);
      try {
        const resumen = await obtenerResumenVentas(token, urlBaseApi, signal);
        setResumenVentas(resumen);
      } catch (err: unknown) {
        if (signal?.aborted) return;
        setError(err instanceof ErrorHttp ? err.message : 'Error al cargar panel de ventas.');
      } finally {
        if (!signal?.aborted) setCargando(false);
      }
    },
    [token, urlBaseApi],
  );

  useEffect(() => {
    const controlador = new AbortController();
    if (pestana === 'productos') {
      void cargarProductosPropios(controlador.signal);
    } else if (pestana === 'pedidos') {
      void cargarPedidosCooperativa(controlador.signal);
    } else {
      void cargarMetricasVentas(controlador.signal);
    }

    return () => {
      controlador.abort();
    };
  }, [cargarMetricasVentas, cargarPedidosCooperativa, cargarProductosPropios, pestana]);

  const manejarPublicar = async (evento: FormEvent<HTMLFormElement>): Promise<void> => {
    evento.preventDefault();
    if (!token) return;

    const precioNumero = Number(nuevoPrecio.replace(',', '.'));
    const stockNumero = Number(nuevoStock);

    setError(null);
    setOperandoId('nuevo');
    try {
      await publicarProductoCooperativa(
        {
          nombre: nuevoNombre,
          precioUnitario: precioNumero,
          stock: stockNumero,
          unidad: nuevaUnidad,
        },
        token,
        urlBaseApi,
      );
      setNuevoNombre('');
      setNuevoPrecio('');
      setNuevoStock('');
      await cargarProductosPropios();
    } catch (err: unknown) {
      setError(err instanceof ErrorHttp ? err.message : 'No se pudo publicar el producto.');
    } finally {
      setOperandoId(null);
    }
  };

  const manejarAjusteStock = async (
    productoId: string,
    cambios: { readonly ajusteStock?: number; readonly stock?: number },
  ): Promise<void> => {
    if (!token) return;
    setOperandoId(productoId);
    setError(null);
    try {
      await actualizarProductoCooperativa(productoId, cambios, token, urlBaseApi);
      await cargarProductosPropios();
    } catch (err: unknown) {
      setError(err instanceof ErrorHttp ? err.message : 'No se pudo actualizar el stock.');
    } finally {
      setOperandoId(null);
    }
  };

  const manejarEliminarProducto = async (productoId: string): Promise<void> => {
    if (!token) return;
    setOperandoId(productoId);
    setError(null);
    try {
      await eliminarProductoCooperativa(productoId, token, urlBaseApi);
      await cargarProductosPropios();
    } catch (err: unknown) {
      setError(err instanceof ErrorHttp ? err.message : 'No se pudo eliminar el producto.');
    } finally {
      setOperandoId(null);
    }
  };

  const manejarTransicionPedido = async (
    pedidoId: string,
    nuevoEstado: EstadoPedido,
  ): Promise<void> => {
    if (!token) return;
    setOperandoId(pedidoId);
    setError(null);
    try {
      await actualizarEstadoPedido(pedidoId, nuevoEstado, token, urlBaseApi);
      await cargarPedidosCooperativa();
    } catch (err: unknown) {
      setError(err instanceof ErrorHttp ? err.message : 'No se pudo cambiar el estado del pedido.');
    } finally {
      setOperandoId(null);
    }
  };

  const maximoMensual =
    resumenVentas && resumenVentas.ventasPorMes.length > 0
      ? Math.max(...resumenVentas.ventasPorMes.map((m) => m.total), 1)
      : 1;

  return (
    <section aria-label="Panel de Cooperativa">
      <div className={estilos['barraNavegacionVista'] ?? 'barraNavegacionVista'}>
        <div>
          <span className={estilos['tituloSeccionDemo'] ?? 'tituloSeccionDemo'}>
            Gestión de Cooperativa
          </span>
          <h2 style={{ margin: '0.15rem 0 0', fontSize: '1.55rem', color: '#1e293b' }}>
            Panel de Cooperativa
          </h2>
        </div>

        <nav className={estilos['pestanasModo'] ?? 'pestanasModo'} aria-label="Secciones cooperativa">
          <button
            type="button"
            className={
              pestana === 'productos'
                ? (estilos['botonPestanaActiva'] ?? 'botonPestanaActiva')
                : (estilos['botonPestana'] ?? 'botonPestana')
            }
            onClick={() => setPestana('productos')}
          >
            Productos (ABM)
          </button>
          <button
            type="button"
            className={
              pestana === 'pedidos'
                ? (estilos['botonPestanaActiva'] ?? 'botonPestanaActiva')
                : (estilos['botonPestana'] ?? 'botonPestana')
            }
            onClick={() => setPestana('pedidos')}
          >
            Pedidos recibidos
          </button>
          <button
            type="button"
            className={
              pestana === 'ventas'
                ? (estilos['botonPestanaActiva'] ?? 'botonPestanaActiva')
                : (estilos['botonPestana'] ?? 'botonPestana')
            }
            onClick={() => setPestana('ventas')}
          >
            Panel de ventas
          </button>
        </nav>
      </div>

      {error ? (
        <div
          role="alert"
          className={estilos['alertaError'] ?? 'alertaError'}
          style={{ marginBottom: '1rem' }}
        >
          {error}
        </div>
      ) : null}

      {pestana === 'productos' ? (
        <div>
          <form
            className={estilos['tarjetaFormularioAbm'] ?? 'tarjetaFormularioAbm'}
            onSubmit={(e) => {
              void manejarPublicar(e);
            }}
          >
            <h3 style={{ margin: '0 0 0.85rem', fontSize: '1.05rem', color: '#1e293b' }}>
              Nuevo producto
            </h3>
            <div className={estilos['grillaNuevoProducto'] ?? 'grillaNuevoProducto'}>
              <div className={estilos['grupoCampo'] ?? 'grupoCampo'}>
                <label
                  htmlFor="abm-nombre"
                  className={estilos['etiquetaCampo'] ?? 'etiquetaCampo'}
                >
                  Nombre
                </label>
                <input
                  id="abm-nombre"
                  type="text"
                  required
                  placeholder="Ej: Miel de queñua 500g"
                  className={estilos['entradaTexto'] ?? 'entradaTexto'}
                  value={nuevoNombre}
                  onChange={(e) => setNuevoNombre(e.target.value)}
                />
              </div>

              <div className={estilos['grupoCampo'] ?? 'grupoCampo'}>
                <label
                  htmlFor="abm-precio"
                  className={estilos['etiquetaCampo'] ?? 'etiquetaCampo'}
                >
                  Precio ($)
                </label>
                <input
                  id="abm-precio"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="2500"
                  className={estilos['entradaTexto'] ?? 'entradaTexto'}
                  value={nuevoPrecio}
                  onChange={(e) => setNuevoPrecio(e.target.value)}
                />
              </div>

              <div className={estilos['grupoCampo'] ?? 'grupoCampo'}>
                <label
                  htmlFor="abm-stock"
                  className={estilos['etiquetaCampo'] ?? 'etiquetaCampo'}
                >
                  Stock
                </label>
                <input
                  id="abm-stock"
                  type="number"
                  step="1"
                  min="0"
                  required
                  placeholder="10"
                  className={estilos['entradaTexto'] ?? 'entradaTexto'}
                  value={nuevoStock}
                  onChange={(e) => setNuevoStock(e.target.value)}
                />
              </div>

              <div className={estilos['grupoCampo'] ?? 'grupoCampo'}>
                <label
                  htmlFor="abm-unidad"
                  className={estilos['etiquetaCampo'] ?? 'etiquetaCampo'}
                >
                  Unidad
                </label>
                <input
                  id="abm-unidad"
                  type="text"
                  required
                  className={estilos['entradaTexto'] ?? 'entradaTexto'}
                  value={nuevaUnidad}
                  onChange={(e) => setNuevaUnidad(e.target.value)}
                />
              </div>

              <button
                type="submit"
                disabled={operandoId === 'nuevo'}
                className={estilos['botonPrimario'] ?? 'botonPrimario'}
              >
                {operandoId === 'nuevo' ? 'Publicando...' : 'Publicar'}
              </button>
            </div>
          </form>

          {cargando ? (
            <div role="status" className={estilos['tarjetaAcceso'] ?? 'tarjetaAcceso'}>
              Cargando inventario de la cooperativa...
            </div>
          ) : (
            <div className={estilos['listaAbm'] ?? 'listaAbm'}>
              {productos.map((prod) => {
                const ocupado = operandoId === prod.id;
                return (
                  <div
                    key={prod.id}
                    className={estilos['filaProductoAbm'] ?? 'filaProductoAbm'}
                  >
                    <div>
                      <strong style={{ display: 'block', fontSize: '0.98rem', color: '#1e293b' }}>
                        {prod.nombre}
                      </strong>
                      <span style={{ fontSize: '0.86rem', color: '#64748b' }}>
                        {formatearPrecioPesosArgentinos(prod.precio)} · Stock: {prod.stock}
                      </span>
                    </div>

                    <div className={estilos['accionesAbm'] ?? 'accionesAbm'}>
                      <button
                        type="button"
                        disabled={ocupado || prod.stock <= 0}
                        className={estilos['botonAccionChico'] ?? 'botonAccionChico'}
                        onClick={() => {
                          void manejarAjusteStock(prod.id, { ajusteStock: -1 });
                        }}
                      >
                        -1 stock
                      </button>
                      <button
                        type="button"
                        disabled={ocupado}
                        className={estilos['botonAccionChico'] ?? 'botonAccionChico'}
                        onClick={() => {
                          void manejarAjusteStock(prod.id, { ajusteStock: 1 });
                        }}
                      >
                        +1 stock
                      </button>
                      <button
                        type="button"
                        disabled={ocupado || prod.stock === 0}
                        className={estilos['botonAccionChico'] ?? 'botonAccionChico'}
                        onClick={() => {
                          void manejarAjusteStock(prod.id, { stock: 0 });
                        }}
                      >
                        Sin stock
                      </button>
                      <button
                        type="button"
                        disabled={ocupado}
                        className={estilos['botonPeligroChico'] ?? 'botonPeligroChico'}
                        onClick={() => {
                          void manejarEliminarProducto(prod.id);
                        }}
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {pestana === 'pedidos' ? (
        <div>
          {cargando ? (
            <div role="status" className={estilos['tarjetaAcceso'] ?? 'tarjetaAcceso'}>
              Cargando pedidos recibidos...
            </div>
          ) : pedidosRecibidos.length === 0 ? (
            <div className={estilos['tarjetaAcceso'] ?? 'tarjetaAcceso'}>
              No hay pedidos recibidos para tu cooperativa todavía.
            </div>
          ) : (
            <div className={estilos['grillaPedidos'] ?? 'grillaPedidos'}>
              {pedidosRecibidos.map((ped) => {
                const ocupado = operandoId === ped.id;
                const detalle = ped.items
                  .map((i) => `${i.nombreProducto ?? i.productoId.slice(0, 8)} ×${i.cantidad}`)
                  .join(', ');

                return (
                  <article
                    key={ped.id}
                    className={estilos['tarjetaPedido'] ?? 'tarjetaPedido'}
                  >
                    <div className={estilos['cabeceraPedido'] ?? 'cabeceraPedido'}>
                      <div>
                        <h3 className={estilos['tituloPedido'] ?? 'tituloPedido'}>
                          Pedido #{ped.id.slice(0, 8)}
                        </h3>
                        <span className={estilos['metaItemCarrito'] ?? 'metaItemCarrito'}>
                          Comprador: {ped.nombreComprador ?? ped.compradorId.slice(0, 8)}
                        </span>
                      </div>
                      <span
                        className={`${estilos['insigniaEstado'] ?? ''} ${estilos['estadoPendiente'] ?? ''}`.trim()}
                      >
                        {ETIQUETA_ESTADO_COOP[ped.estado]}
                      </span>
                    </div>

                    <p style={{ margin: 0, fontSize: '0.88rem', color: '#334155' }}>
                      <strong>{formatearPrecioPesosArgentinos(ped.total)}</strong> · {detalle}
                    </p>

                    <div className={estilos['accionesAbm'] ?? 'accionesAbm'}>
                      {ped.estado === 'pendiente' ? (
                        <>
                          <button
                            type="button"
                            disabled={ocupado}
                            className={estilos['botonAccionChico'] ?? 'botonAccionChico'}
                            onClick={() => {
                              void manejarTransicionPedido(ped.id, 'confirmado');
                            }}
                          >
                            Confirmar pedido
                          </button>
                          <button
                            type="button"
                            disabled={ocupado}
                            className={estilos['botonPeligroChico'] ?? 'botonPeligroChico'}
                            onClick={() => {
                              void manejarTransicionPedido(ped.id, 'cancelado');
                            }}
                          >
                            Cancelar
                          </button>
                        </>
                      ) : null}

                      {ped.estado === 'confirmado' ? (
                        <>
                          <button
                            type="button"
                            disabled={ocupado}
                            className={estilos['botonAccionChico'] ?? 'botonAccionChico'}
                            onClick={() => {
                              void manejarTransicionPedido(ped.id, 'enviado');
                            }}
                          >
                            Marcar enviado
                          </button>
                          <button
                            type="button"
                            disabled={ocupado}
                            className={estilos['botonPeligroChico'] ?? 'botonPeligroChico'}
                            onClick={() => {
                              void manejarTransicionPedido(ped.id, 'cancelado');
                            }}
                          >
                            Cancelar
                          </button>
                        </>
                      ) : null}

                      {ped.estado === 'enviado' ? (
                        <button
                          type="button"
                          disabled={ocupado}
                          className={estilos['botonAccionChico'] ?? 'botonAccionChico'}
                          onClick={() => {
                            void manejarTransicionPedido(ped.id, 'entregado');
                          }}
                        >
                          Marcar entregado
                        </button>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {pestana === 'ventas' ? (
        <div>
          {cargando || !resumenVentas ? (
            <div role="status" className={estilos['tarjetaAcceso'] ?? 'tarjetaAcceso'}>
              Calculando métricas de ventas...
            </div>
          ) : (
            <>
              <div className={estilos['bannerVentas'] ?? 'bannerVentas'}>
                <div>
                  <span
                    style={{
                      fontSize: '0.75rem',
                      letterSpacing: '0.08em',
                      textTransform: 'uppercase',
                      color: '#cbd5e1',
                      fontWeight: 700,
                    }}
                  >
                    Total vendido acumulado
                  </span>
                  <p className={estilos['montoAcumuladoVentas'] ?? 'montoAcumuladoVentas'}>
                    {formatearPrecioPesosArgentinos(resumenVentas.totalVendidoAcumulado)}
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
                  <div>
                    <span style={{ fontSize: '0.78rem', color: '#cbd5e1', display: 'block' }}>
                      Pedidos contabilizados
                    </span>
                    <strong style={{ fontSize: '1.2rem' }}>
                      {resumenVentas.pedidosContabilizados}
                    </strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.78rem', color: '#cbd5e1', display: 'block' }}>
                      Cooperativa
                    </span>
                    <strong style={{ fontSize: '1.1rem' }}>
                      {resumenVentas.cooperativa.nombre} ({resumenVentas.cooperativa.region})
                    </strong>
                  </div>
                </div>
              </div>

              <div className={estilos['grillaTablasVentas'] ?? 'grillaTablasVentas'}>
                <div className={estilos['tarjetaTablaVentas'] ?? 'tarjetaTablaVentas'}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.75rem',
                    }}
                  >
                    <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Ventas por producto</h3>
                    <span className={estilos['contadorCarrito'] ?? 'contadorCarrito'}>
                      {resumenVentas.ventasPorProducto.length} productos
                    </span>
                  </div>

                  <table className={estilos['tablaVentas'] ?? 'tablaVentas'}>
                    <thead>
                      <tr>
                        <th>Producto</th>
                        <th>Unidades</th>
                        <th>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resumenVentas.ventasPorProducto.map((venta) => (
                        <tr key={venta.productoId}>
                          <td>{venta.nombre}</td>
                          <td>{venta.unidades}</td>
                          <td>
                            <strong>{formatearPrecioPesosArgentinos(venta.total)}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className={estilos['tarjetaTablaVentas'] ?? 'tarjetaTablaVentas'}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.75rem',
                    }}
                  >
                    <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Ventas por mes</h3>
                    <span className={estilos['contadorCarrito'] ?? 'contadorCarrito'}>
                      {resumenVentas.ventasPorMes.length} meses
                    </span>
                  </div>

                  <table className={estilos['tablaVentas'] ?? 'tablaVentas'}>
                    <thead>
                      <tr>
                        <th>Mes</th>
                        <th>Pedidos</th>
                        <th>Total</th>
                        <th>Proporción</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resumenVentas.ventasPorMes.map((filaMes) => {
                        const porcentaje = Math.max(
                          8,
                          Math.round((filaMes.total / maximoMensual) * 100),
                        );
                        return (
                          <tr key={filaMes.mes}>
                            <td>{filaMes.mes}</td>
                            <td>{filaMes.pedidos}</td>
                            <td>
                              <strong>{formatearPrecioPesosArgentinos(filaMes.total)}</strong>
                            </td>
                            <td>
                              <div className={estilos['pistaProporcion'] ?? 'pistaProporcion'}>
                                <div
                                  className={estilos['rellenoProporcion'] ?? 'rellenoProporcion'}
                                  style={{ width: `${porcentaje}%` }}
                                />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}
