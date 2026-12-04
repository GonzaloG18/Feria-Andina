import { configureStore } from '@reduxjs/toolkit';
import type { Producto } from '../types/dominio';
import { establecerProductos, productoReducer } from './slices/productoSlice';

export const crearStore = (productosIniciales?: readonly Producto[]) => {
  const store = configureStore({
    reducer: {
      producto: productoReducer,
    },
  });

  if (productosIniciales && productosIniciales.length > 0) {
    store.dispatch(establecerProductos(productosIniciales));
  }

  return store;
};

export type AppStore = ReturnType<typeof crearStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
