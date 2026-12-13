import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { ErrorHttp } from '../../services/httpCliente';
import { crearPedido } from '../../services/pedidoService';
import type { ItemCarrito, Pedido, ProductoCatalogo } from '../../types/dominio';

export type EstadoConfirmacionCompra = 'idle' | 'submitting' | 'succeeded' | 'failed';

export interface EstadoCarrito {
  readonly cooperativaId: string | null;
  readonly cooperativaNombre: string | null;
  readonly items: readonly ItemCarrito[];
  readonly estadoCompra: EstadoConfirmacionCompra;
  readonly errorCompra: string | null;
  readonly ultimoPedidoConfirmado: Pedido | null;
}

export interface PayloadAgregarAlCarrito {
  readonly producto: ProductoCatalogo;
  readonly cooperativaNombre?: string;
}

export interface ArgumentosConfirmarCompra {
  readonly tokenBearer: string;
  readonly urlBaseApi?: string;
}

const estadoInicial: EstadoCarrito = {
  cooperativaId: null,
  cooperativaNombre: null,
  items: [],
  estadoCompra: 'idle',
  errorCompra: null,
  ultimoPedidoConfirmado: null,
};

function aCentavos(monto: number): number {
  return Math.round(monto * 100);
}

/**
 * Calcula el subtotal exacto en pesos argentinos de una línea del carrito operando en centavos enteros.
 */
export function calcularSubtotalLineaCarrito(item: Pick<ItemCarrito, 'precioUnitario' | 'cantidad'>): number {
  return (aCentavos(item.precioUnitario) * item.cantidad) / 100;
}

/**
 * Calcula el total acumulado del carrito en pesos argentinos sin deriva de punto flotante.
 */
export function calcularTotalCarrito(items: readonly Pick<ItemCarrito, 'precioUnitario' | 'cantidad'>[]): number {
  const totalCentavos = items.reduce(
    (acum, item) => acum + aCentavos(item.precioUnitario) * item.cantidad,
    0,
  );
  return totalCentavos / 100;
}

/**
 * Cuenta la suma total de unidades cargadas en el carrito.
 */
export function calcularUnidadesCarrito(items: readonly Pick<ItemCarrito, 'cantidad'>[]): number {
  return items.reduce((acum, item) => acum + item.cantidad, 0);
}

/**
 * Confirma la compra del carrito contra `POST /pedidos` con token JWT Bearer.
 * El servidor recalcula precios reales desde MySQL y bloquea el stock de forma atómica.
 */
export const confirmarCompraCarrito = createAsyncThunk<
  Pedido,
  ArgumentosConfirmarCompra,
  { state: { carrito: EstadoCarrito }; rejectValue: string }
>('carrito/confirmarCompra', async (argumentos, thunkApi) => {
  const { cooperativaId, items } = thunkApi.getState().carrito;

  if (!argumentos.tokenBearer.trim()) {
    return thunkApi.rejectWithValue('Debes iniciar sesión como comprador para confirmar la compra.');
  }
  if (!cooperativaId || items.length === 0) {
    return thunkApi.rejectWithValue('El carrito está vacío.');
  }

  try {
    return await crearPedido(
      {
        cooperativaId,
        items: items.map((item) => ({
          productoId: item.productoId,
          cantidad: item.cantidad,
        })),
      },
      argumentos.tokenBearer,
      argumentos.urlBaseApi,
      thunkApi.signal,
    );
  } catch (error: unknown) {
    if (error instanceof ErrorHttp) {
      return thunkApi.rejectWithValue(error.message);
    }
    return thunkApi.rejectWithValue('No se pudo procesar la compra en este momento.');
  }
});

const carritoSlice = createSlice({
  name: 'carrito',
  initialState: estadoInicial,
  reducers: {
    agregarProductoAlCarrito(state, action: PayloadAction<PayloadAgregarAlCarrito>) {
      const { producto, cooperativaNombre } = action.payload;
      if (producto.stock <= 0) {
        return;
      }

      state.errorCompra = null;
      if (state.estadoCompra === 'succeeded') {
        state.estadoCompra = 'idle';
      }

      // Cada pedido pertenece a una única cooperativa: si cambia de cooperativa, reinicia el carrito para la nueva.
      if (state.cooperativaId !== null && state.cooperativaId !== producto.cooperativaId) {
        state.items = [];
      }

      state.cooperativaId = producto.cooperativaId;
      if (cooperativaNombre) {
        state.cooperativaNombre = cooperativaNombre;
      }

      const existente = state.items.find((item) => item.productoId === producto.id);
      if (existente) {
        existente.precioUnitario = producto.precio;
        existente.stockDisponible = producto.stock;
        if (existente.cantidad < producto.stock) {
          existente.cantidad += 1;
        }
        return;
      }

      state.items.push({
        productoId: producto.id,
        nombre: producto.nombre,
        precioUnitario: producto.precio,
        cantidad: 1,
        stockDisponible: producto.stock,
      });
    },

    incrementarCantidadCarrito(state, action: PayloadAction<string>) {
      const item = state.items.find((entrada) => entrada.productoId === action.payload);
      if (!item) {
        return;
      }
      if (item.cantidad < item.stockDisponible) {
        item.cantidad += 1;
        state.errorCompra = null;
      }
    },

    disminuirCantidadCarrito(state, action: PayloadAction<string>) {
      const indice = state.items.findIndex((entrada) => entrada.productoId === action.payload);
      if (indice === -1) {
        return;
      }
      const item = state.items[indice];
      if (!item) {
        return;
      }

      state.errorCompra = null;
      if (item.cantidad <= 1) {
        state.items.splice(indice, 1);
        if (state.items.length === 0) {
          state.cooperativaId = null;
          state.cooperativaNombre = null;
        }
        return;
      }

      item.cantidad -= 1;
    },

    quitarProductoDelCarrito(state, action: PayloadAction<string>) {
      state.items = state.items.filter((entrada) => entrada.productoId !== action.payload);
      state.errorCompra = null;
      if (state.items.length === 0) {
        state.cooperativaId = null;
        state.cooperativaNombre = null;
      }
    },

    sincronizarCatalogoConCarrito(state, action: PayloadAction<readonly ProductoCatalogo[]>) {
      const mapaCatalogo = new Map(action.payload.map((p) => [p.id, p]));
      const actualizados: ItemCarrito[] = [];

      for (const item of state.items) {
        const fresco = mapaCatalogo.get(item.productoId);
        if (!fresco) {
          actualizados.push(item);
          continue;
        }
        if (fresco.stock <= 0) {
          continue;
        }
        actualizados.push({
          ...item,
          nombre: fresco.nombre,
          precioUnitario: fresco.precio,
          stockDisponible: fresco.stock,
          cantidad: Math.min(item.cantidad, fresco.stock),
        });
      }

      state.items = actualizados;
      if (state.items.length === 0) {
        state.cooperativaId = null;
        state.cooperativaNombre = null;
      }
    },

    vaciarCarrito(state) {
      state.cooperativaId = null;
      state.cooperativaNombre = null;
      state.items = [];
      state.errorCompra = null;
      if (state.estadoCompra === 'failed') {
        state.estadoCompra = 'idle';
      }
    },

    limpiarAvisoCompra(state) {
      state.estadoCompra = 'idle';
      state.errorCompra = null;
      state.ultimoPedidoConfirmado = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(confirmarCompraCarrito.pending, (state) => {
        state.estadoCompra = 'submitting';
        state.errorCompra = null;
      })
      .addCase(confirmarCompraCarrito.fulfilled, (state, action) => {
        state.estadoCompra = 'succeeded';
        state.errorCompra = null;
        state.ultimoPedidoConfirmado = {
          ...action.payload,
          items: action.payload.items.map((item) => ({ ...item })),
        };
        state.items = [];
        state.cooperativaId = null;
        state.cooperativaNombre = null;
      })
      .addCase(confirmarCompraCarrito.rejected, (state, action) => {
        if (action.meta.aborted) {
          state.estadoCompra = 'idle';
          return;
        }
        state.estadoCompra = 'failed';
        state.errorCompra =
          action.payload ?? action.error.message ?? 'No se pudo confirmar el pedido.';
      });
  },
});

export const {
  agregarProductoAlCarrito,
  incrementarCantidadCarrito,
  disminuirCantidadCarrito,
  quitarProductoDelCarrito,
  sincronizarCatalogoConCarrito,
  vaciarCarrito,
  limpiarAvisoCompra,
} = carritoSlice.actions;

export const carritoReducer = carritoSlice.reducer;
