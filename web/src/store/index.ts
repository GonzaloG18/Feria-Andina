import { configureStore } from '@reduxjs/toolkit';
import type { Producto } from '../types/dominio';
import { carritoReducer } from './slices/carritoSlice';
import { catalogoReducer } from './slices/catalogoSlice';
import { establecerProductos, productoReducer } from './slices/productoSlice';
import { sesionReducer } from './slices/sesionSlice';

export const crearStore = (productosIniciales?: readonly Producto[]) => {
  const store = configureStore({
    reducer: {
      producto: productoReducer,
      catalogo: catalogoReducer,
      carrito: carritoReducer,
      sesion: sesionReducer,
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
