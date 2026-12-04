# Bitácora M3 · Catálogo de Feria Andina

## Herramienta usada
- **Asistente de IA:** Google Antigravity (integrado con Visual Studio Code y reglas activas en `AGENTS.md`).
- **Prompts utilizados:** Prompt encadenado de 2 etapas (Backend Express + PostgreSQL + Vitest/Supertest en `/api` y Frontend React + TypeScript + Redux Toolkit + CSS Modules + React Testing Library en `/web`) solicitando código de producción, tests automatizados y documentación sincronizada en conjunto.

## Decisiones sobre el código de la IA

### 1. Proyección SQL de columnas en `productoService.ts` (`GET /productos`)
- **Decisión:** 🟡 ajustar
- **Por qué:** Si bien el código generado evitó correctamente `SELECT *`, usó consultas parametrizadas (`$1, $2, $3` sin interpolación de strings) y validó `cooperativaId >= 1` y `pagina >= 1` antes de calcular el `OFFSET`, la consulta inicial escribía `SELECT id, nombre, precio, stock, cooperativa_id`. Al contrastarla con el modelo físico de datos del proyecto (`docs/api-pedidos.md` y el resto de `productoService.ts`), la columna real en PostgreSQL es `precio_unitario`, por lo que al conectarse a la base real habría arrojado `column "precio" does not exist`.
- **Qué cambié:** Ajusté la consulta en `api/src/services/productoService.ts` a `SELECT id, nombre, precio_unitario AS precio, stock, cooperativa_id` para respetar tanto el esquema físico de PostgreSQL como el contrato JSON requerido por el frontend, y sumé `expect(sqlEjecutado).not.toContain('SELECT *')` en `productosCatalogo.spec.ts`.

### 2. Cancelación de peticiones en vuelo en `Catalogo.tsx` y `catalogoSlice.ts`
- **Decisión:** 🟡 ajustar
- **Por qué:** El tipado de `catalogoSlice.ts` (`'idle' | 'loading' | 'succeeded' | 'failed'`) y el uso exclusivo de `useAppSelector` / `useAppDispatch` con `key={producto.id}` en `Catalogo.tsx` eran correctos y sin ningún `any`, pero el `useEffect` despachaba `void dispatch(obtenerCatalogoProductos(...))` sin abortar la petición en curso al cambiar rápidamente de cooperativa o desmontar el componente, lo que podía provocar una condición de carrera o pasar `estado` a `'failed'` ante una cancelación intencional.
- **Qué cambié:** Guardé la promesa despachada en `Catalogo.tsx` devolviendo `() => { peticion.abort(); }` en la limpieza del `useEffect`, e incorporé la guarda `if (action.meta.aborted) return;` dentro de `obtenerCatalogoProductos.rejected` en `catalogoSlice.ts`.

### 3. Queries accesibles y mock de `fetch` en `TarjetaProducto.test.tsx`
- **Decisión:** 🟡 ajustar *(queries de Testing Library 🟢 aceptadas; mock de red ajustado)*
- **Por qué:** Las consultas en `TarjetaProducto.test.tsx` ya cumplían con buenas prácticas de accesibilidad usando `screen.getByRole('article')`, `screen.getByRole('heading', { name: ..., level: 3 })` y `screen.getByText(...)` (sin ningún `getByTestId` ni `data-testid`), pero la simulación de `globalThis.fetch` usaba una reasignación manual con doble casteo `as unknown as typeof fetch`.
- **Qué cambié:** Mantuve intactas todas las queries por rol y texto y reemplacé la reasignación manual de `fetch` por `vi.spyOn(globalThis, 'fetch').mockResolvedValue(...)` junto con `vi.restoreAllMocks()` en `afterEach`, eliminando el doble casteo.

## Prueba de los tests
- **Qué rompí a propósito:** En `web/src/client/TarjetaProducto.tsx` cambié la condición `const agotado = producto.stock === 0;` por `const agotado = producto.stock < 0;`, haciendo que un producto con `stock: 0` renderizara `<span class="_etiquetaStock_26c6d2">Stock disponible: 0</span>` en lugar de `Sin stock`.
- **Qué test falló:** Al ejecutar `npx vitest run` en `/web`, fallaron inmediatamente **2 tests** en `src/__tests__/TarjetaProducto.test.tsx` con código de salida `1`:
  1. `TarjetaProducto (React Testing Library) > muestra exactamente el texto "Sin stock" en el caso crítico donde stock === 0` (línea 50)
  2. `Catalogo conectado a Redux Toolkit (useAppSelector / useAppDispatch) > renderiza estados de carga y tarjetas de productos al resolver GET /productos?cooperativaId=X&pagina=Y` (línea 88)
  Ambos arrojaron `TestingLibraryElementError: Unable to find an element with the text: Sin stock`, confirmando que la suite detecta regresiones reales en la regla crítica de agotamiento de stock. Luego restauré `producto.stock === 0` y los 3 tests volvieron a pasar en verde.

## Lo que sumaría al AGENTS.md
- Prohibir explícitamente `SELECT *` en consultas SQL; exigir proyectar siempre las columnas exactas requeridas por el contrato del endpoint verificando que coincidan con los nombres físicos del esquema (usando `AS` cuando el contrato JSON difiera).
- Exigir que en React Testing Library se prioricen consultas accesibles (`getByRole`, `getByText`) en lugar de `getByTestId`, y prohibir tanto `any` como dobles casteos forzados (`as unknown as ...`) en slices y tests (preferir `vi.spyOn`).
- Exigir que toda paginación valide límites inferiores estrictos (`pagina >= 1`, entero positivo) antes de calcular el `OFFSET`, y que todo `useEffect` que despache un `createAsyncThunk` cancele la petición en su función de limpieza (`abort()`).
