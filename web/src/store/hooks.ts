import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from './index';

/**
 * Hook tipado de despacho para el store de Feria Andina (sin uso de `any`).
 */
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();

/**
 * Hook tipado de selección de estado para el store de Feria Andina (sin uso de `any`).
 */
export const useAppSelector = useSelector.withTypes<RootState>();
