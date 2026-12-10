/**
 * Convierte un monto decimal (número o texto SQL DECIMAL) a centavos enteros para operar sin errores IEEE-754.
 */
export function aCentavos(monto: number | string): number {
  return Math.round(Number(monto) * 100);
}

/**
 * Convierte centavos enteros nuevamente a monto decimal con hasta 2 decimales exactos.
 */
export function desdeCentavos(centavos: number): number {
  return centavos / 100;
}

/**
 * Normaliza un valor monetario redondeándolo a 2 decimales mediante centavos enteros.
 */
export function redondearMoneda(monto: number | string): number {
  return desdeCentavos(aCentavos(monto));
}

/**
 * Calcula `precioUnitario * cantidad` operando exclusivamente en centavos enteros.
 */
export function multiplicarMontoPorCantidad(precioUnitario: number, cantidad: number): number {
  return desdeCentavos(aCentavos(precioUnitario) * cantidad);
}
