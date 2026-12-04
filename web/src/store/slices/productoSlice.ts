import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { ErrorHttp } from '../../services/httpCliente';
import { listarProductos } from '../../services/productoService';
import type { Producto } from '../../types/dominio';

interface EstadoProductos {
  readonly lista: readonly Producto[];
  readonly cargando: boolean;
  readonly error: string | null;
}

const estadoInicial: EstadoProductos = {
  lista: [],
  cargando: false,
  error: null,
};

export const cargarProductos = createAsyncThunk<
  readonly Producto[],
  string | undefined,
  { rejectValue: string }
>('producto/cargarProductos', async (urlBase, thunkApi) => {
  try {
    return await listarProductos(urlBase, thunkApi.signal);
  } catch (error: unknown) {
    if (error instanceof ErrorHttp) {
      return thunkApi.rejectWithValue(error.message);
    }
    return thunkApi.rejectWithValue('No se pudieron cargar los productos.');
  }
});

const productoSlice = createSlice({
  name: 'producto',
  initialState: estadoInicial,
  reducers: {
    establecerProductos(state, action: PayloadAction<readonly Producto[]>) {
      state.lista = [...action.payload];
      state.cargando = false;
      state.error = null;
    },
    establecerCargandoProductos(state, action: PayloadAction<boolean>) {
      state.cargando = action.payload;
    },
    establecerErrorProductos(state, action: PayloadAction<string | null>) {
      state.error = action.payload;
      state.cargando = false;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(cargarProductos.pending, (state) => {
        state.cargando = true;
        state.error = null;
      })
      .addCase(cargarProductos.fulfilled, (state, action) => {
        state.lista = [...action.payload];
        state.cargando = false;
        state.error = null;
      })
      .addCase(cargarProductos.rejected, (state, action) => {
        state.cargando = false;
        state.error = action.payload ?? 'Error al cargar el catálogo.';
      });
  },
});

export const {
  establecerProductos,
  establecerCargandoProductos,
  establecerErrorProductos,
} = productoSlice.actions;

export const productoReducer = productoSlice.reducer;
