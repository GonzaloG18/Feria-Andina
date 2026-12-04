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
2. **Despacho desde `Catalogo.tsx` y separación DEV/PROD:**
   - El componente cliente `Catalogo` usa exclusivamente `useAppDispatch` y `useAppSelector` (`web/src/store/hooks.ts`), cancela la solicitud previa en un `useRef` tanto en `useEffect` como al paginar con `irAPagina`, y mantiene visible el botón **Anterior** incluso si una página `> 1` llega vacía.
   - En `main.tsx`, el selector de escenarios de demostración (`PanelDesarrolloCatalogo.tsx`) se monta únicamente cuando `import.meta.env.DEV === true`, quedando excluido del bundle de producción.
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
- **Disponibilidad de stock:**
  - Si `producto.stock > 0`: muestra `Stock disponible: <stock>` con estilo verde `.etiquetaStock`.
  - Si `producto.stock === 0`: muestra **exactamente** el texto `Sin stock` con estilo de alerta `.etiquetaSinStock`.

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
