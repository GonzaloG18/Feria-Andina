# Documentación Frontend · Vista de Catálogo Paginado (`/web`)

Resumen técnico de la implementación del catálogo de productos por cooperativa en **Feria Andina** consumiendo `GET /productos?cooperativaId=X&pagina=Y`.

---

## 1. Flujo de datos del slice `catalogo` (`catalogoSlice.ts`)

El estado global del catálogo reside en `web/src/store/slices/catalogoSlice.ts` y se registra en el store bajo la clave `catalogo`:

1. **Estado inicial (`idle`):**
   - `productos`: `[]`
   - `paginaActual`: `1`
   - `haySiguiente`: `false`
   - `cooperativaIdActual`: `null` (`UUID`)
   - `requestIdActual`: `null` (previene condiciones de carrera ante respuestas fuera de orden)
   - `estado`: `'idle'` (`'idle' | 'loading' | 'succeeded' | 'failed'`)
   - `error`: `null`
2. **Despacho desde `Catalogo.tsx` y vista lista para producción:**
   - El componente cliente `Catalogo` usa exclusivamente `useAppDispatch` y `useAppSelector` (`web/src/store/hooks.ts`), cancela la solicitud previa en un `useRef` tanto en `useEffect` como al paginar con `irAPagina`, y mantiene visible el botón **Anterior** incluso si una página `> 1` llega vacía.
   - `main.tsx` renderiza directamente la interfaz limpia de **Feria Andina** conectada a `VITE_API_URL` (por defecto `/api`), sin controles de depuración ni botones de prueba de error.
3. **Transiciones del ciclo de petición:**
   - **`pending` (`estado = 'loading'`):** limpia errores previos, actualiza `cooperativaIdActual` y `paginaActual`, y `Catalogo.tsx` muestra el indicador accesible `role="status"`.
   - **`fulfilled` (`estado = 'succeeded'`):** almacena `productos` y `paginacion.pagina`. Si la lista viene vacía, `Catalogo.tsx` muestra el estado vacío; si trae ítems, renderiza `<TarjetaProducto key={producto.id} producto={producto} />` con CSS Modules (`Catalogo.module.css`).
   - **`rejected` (`estado = 'failed'`):** captura el mensaje de `ErrorHttp` (por ejemplo HTTP `400`) en `error` y `Catalogo.tsx` muestra `role="alert"` con botón **Reintentar**.

---

## 2. Props y comportamiento de `TarjetaProducto`

Archivo: `web/src/client/TarjetaProducto.tsx` (estilos encapsulados en `TarjetaProducto.module.css`).

### Interfaz `TarjetaProductoProps`

| Prop | Tipo | Requerida | Descripción |
| :--- | :--- | :---: | :--- |
| `producto` | `ProductoCatalogo` | Sí | Objeto con `{ id, nombre, precio, stock, cooperativaId }` (`UUID` en `camelCase`). |

### Reglas visuales

- **Nombre:** renderizado en un encabezado semántico `<h3>` (`role="heading"`).
- **Precio en pesos argentinos (`$`):** formateado mediante `Intl.NumberFormat('es-AR')` anteponiendo `$` (ej. `4500` -> `$4.500`).
- **Disponibilidad de stock y controles rápidos de carrito:**
  - Si `producto.stock > 0`: muestra `Stock disponible: <stock>` y, cuando `habilitarCarrito` está activo, renderiza el botón **Agregar al carrito** o los controles rápidos `−` / `N en carrito` / `+` (deshabilitando `+` al alcanzar `producto.stock`).
  - Si `producto.stock === 0`: muestra **exactamente** el texto `Sin stock` junto a la insignia `Agotado` y el botón `No disponible` deshabilitado.

---

## 2.1 Flujo del Carrito de Compras (`carritoSlice.ts` + `CarritoCompras.tsx`)

- **Estado tipado (`EstadoCarrito`):** mantiene `cooperativaId`, `cooperativaNombre`, `items` (`productoId`, `nombre`, `precioUnitario`, `cantidad`, `stockDisponible`), `estadoCompra` (`idle | submitting | succeeded | failed`), `errorCompra` y `ultimoPedidoConfirmado`.
- **Controles `+` y `−` y precios en vivo:**
  - `incrementarCantidadCarrito`: suma `1` unidad hasta el límite `stockDisponible`.
  - `disminuirCantidadCarrito`: resta `1` unidad y retira la línea si llega a `0`.
  - `calcularSubtotalLineaCarrito` y `calcularTotalCarrito`: operan en **centavos enteros** (`Math.round(precio * 100)`) para reflejar al instante precios con decimales (ej. `$100,33`) sin errores de coma flotante.
- **Confirmación segura (`confirmarCompraCarrito`):** envía `POST /pedidos` con `Authorization: Bearer <token>`, limpia el carrito tras recibir `201 Created` y dispara la recarga del catálogo para reflejar el stock descontado en tiempo real.
- **Identidad visual:** paleta **Andino Terracota y Pizarra** (`#9a3412` terracota, `#1e293b` pizarra profunda y `#faf6f0` arena cálida) con vistas integradas de **Acceso** (`PantallaAcceso.tsx`), **Mis pedidos** (`VistaMisPedidos.tsx`) y **Panel de Cooperativa** (`PanelCooperativa.tsx`).

---

## 3. Cómo ejecutar los tests y verificaciones

Desde la carpeta `/web`:

```bash
# Ejecutar todas las pruebas (React Testing Library con Vitest/jsdom + suite de servicios/store)
npm test

# Ejecutar únicamente los tests de componentes con Vitest y React Testing Library
npx vitest run

# Verificar tipado estricto TypeScript (sin any) y estilo ESLint
npm run typecheck
npm run lint
```

La suite `web/src/__tests__/TarjetaProducto.test.tsx` valida con `getByRole` y `getByText` tanto el renderizado con stock disponible como el caso crítico `stock === 0` (`Sin stock`) y la integración de `<Catalogo />` con Redux Toolkit.
