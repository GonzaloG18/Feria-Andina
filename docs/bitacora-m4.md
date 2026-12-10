# Bitácora M4 · Calidad antes del deploy

## Tests
- **Regla elegida:** Validación transaccional de stock, integridad monetaria en centavos y prevención de interbloqueos al crear un pedido (`crearPedido` en `api/src/services/pedidoService.ts`).
- **Casos borde de la IA (✅ validados / ❌ descartados):**
  - ✅ **Validado 1 (Límite superior exacto `stock === cantidad`):** comprar las últimas `5` unidades de un producto con `stock = 5` debe responder `201`, calcular el total exacto y dejar `stock = 0` (`api/src/__tests__/crearPedido.unit.spec.ts`).
  - ✅ **Validado 2 (Producto agotado `stock === 0`):** pedir `1` unidad sobre un producto con `stock = 0` debe abortar con `409 Conflict` sin insertar cabecera ni ítems.
  - ✅ **Validado 3 (Exceso por 1 unidad `stock < cantidad`):** pedir `5` unidades con `stock = 4` (o fallar en el segundo ítem de un pedido múltiple) debe disparar `409 Conflict` y revertir con `ROLLBACK` cualquier descuento previo de la misma transacción (`api/src/__tests__/pedidos.integracion.spec.ts`).
  - ✅ **Validado 4 (Límite inferior inválido `cantidad === 0` vs mínimo válido `cantidad === 1`):** `0` se rechaza con `400 Bad Request` antes de abrir transacción; `1` descuenta exactamente una unidad.
  - ✅ **Validado 5 (Cantidades negativas, decimales o `NaN`):** `-3`, `1.5` y `NaN` se rechazan con `400 Bad Request` sin tocar la base de datos.
  - ✅ **Validado 6 (Ítems duplicados del mismo `productoId` en un mismo pedido):** enviar dos líneas del mismo producto (incluso con espacios `'  prod-1  '`) para intentar esquivar el control de stock por línea se rechaza con `400 Bad Request`.
  - ✅ **Validado 7 (Precisión decimal en centavos IEEE-754):** `19.99 * 3` calcula exactamente `59.97` operando en centavos enteros (`Math.round(monto * 100)`), evitando residuos como `59.970000000000006`.
  - ✅ **Validado 8 (Concurrencia y orden determinista `SELECT ... FOR UPDATE`):** si un pedido envía `['prod-z', 'prod-a']`, el servicio bloquea las filas en orden alfabético `['prod-a', 'prod-z']` para impedir *deadlocks* entre compras simultáneas.
  - ❌ **Descartado 9 (Cantidades fraccionarias como `0.25 kg`):** descartado porque en el modelo de dominio de Feria Andina cada producto define su presentación comercial cerrada en `unidad` (`1kg`, `500g`, `frasco 450g`) y el inventario `stock` se contabiliza en unidades enteras discretas.
  - ❌ **Descartado 10 (División automática de un carrito multimarca en varios sub-pedidos):** descartado porque el equipo definió como regla de negocio del MVP que cada pedido pertenece a **una única cooperativa** para respetar su despacho y liquidación independiente.

- **Qué mostró la cobertura:**
  Al ejecutar el reporte nativo V8 (`npm run test:coverage` -> `node --test --experimental-test-coverage "dist/__tests__/*.test.js"`):

  ```text
  file                         | line % | branch % | funcs % | observación principal
  -----------------------------|--------|----------|---------|-----------------------------------------------
  app.js                       | 100.00 |   100.00 |  100.00 | Montaje completo de middlewares y rutas
  routes/*.js                  | 100.00 |   100.00 |  100.00 | Todas las rutas registradas
  middlewares/errores.js       |  95.65 |    50.00 |  100.00 | Falta rama NODE_ENV === 'production'
  validators/comunValidator.js |  89.47 |    87.50 |  100.00 | Validación estructural cubierta
  validators/pedidoValidator.js|  85.14 |    23.33 |  100.00 | Faltaban combinaciones opcionales de paginación
  middlewares/autenticacion.js |  59.57 |    75.00 |   75.00 | Faltaba probar tokens JWT adulterados
  controllers/autenticacion... |  11.54 |   100.00 |    0.00 | Hallazgo crítico: registro/login sin test E2E
  all files (base node:test)   |  46.43 |    72.43 |   52.94 | Complementado con 24 tests Vitest + Supertest
  ```

  **Lectura crítica del reporte:**
  1. La suite base de `node:test` cubría al `100%` el cableado de rutas, `app.ts` y validadores principales, pero dejaba con baja cobertura directa a `autenticacionController.ts` (`11.54%`) y ramas negativas de `autenticacion.ts`.
  2. Inspeccionar precisamente ese hueco de cobertura en `autenticacionController.ts` permitió descubrir la vulnerabilidad **OWASP A01:2025** en `POST /autenticacion/registro` (auto-asignación anónima del rol `cooperativa`) y cubrirla junto con las pruebas de integración SQL en Vitest + Supertest (`pedidos.integracion.spec.ts` y `seguridadOwasp.spec.ts`, llevando el total a **38 tests en `/api` y 11 tests en `/web`**).

---

## Refactors

Se diagnosticaron 3 *code smells* con asistencia de IA y se aplicaron refactors preservando el `100%` del comportamiento observable (todos los tests preexistentes pasaron sin modificar ninguna aserción), cada uno aislado en su propio commit:

| Smell | Archivo | Commit |
|---|---|---|
| **Duplicated Code & Primitive Obsession:** conversión manual repetida a centavos enteros (`Math.round(Number(valor) * 100)`) duplicada entre servicios de productos y pedidos. | `api/src/utils/moneda.ts`, `api/src/services/productoService.ts`, `api/src/services/pedidoService.ts` | [`266b1cb`](https://github.com/GonzaloG18/Feria-Andina/commit/266b1cb) |
| **Long Function / Niveles de abstracción mezclados:** `crearPedido` mezclaba normalización de strings, detección de ítems duplicados y ordenamiento anti-deadlock con la ejecución de la transacción SQL. | `api/src/services/pedidoService.ts` (`prepararSolicitudPedidoValidada`) | [`7e21183`](https://github.com/GonzaloG18/Feria-Andina/commit/7e21183) |
| **God Router / Responsabilidades acopladas:** validaciones de `req.body` y lógica de transporte HTTP incrustadas dentro de los archivos de rutas Express. | `api/src/controllers/*`, `api/src/validators/*`, `api/src/routes/*` | [`25925b3`](https://github.com/GonzaloG18/Feria-Andina/commit/25925b3) |

---

## Code review (PR: https://github.com/GonzaloG18/Feria-Andina/compare/main...feat/mysql)

Revisión técnica rigurosa previa a producción sobre los cambios de catálogo, pedidos transaccionales y carrito:

| Comentario de la IA | Veredicto | Motivo |
|---|---|---|
| **1. Riesgo de conexión envenenada si falla `ROLLBACK`:** en `ejecutarEnTransaccion` (`db.ts`), si `ROLLBACK` lanza excepción tras un corte de red, se perdía el error original de negocio y la conexión rota volvía al pool. | 🟢 correcto | Un fallo en `ROLLBACK` ocultaba la causa raíz y dejaba una conexión inconsistente en el pool. Se protegió `ROLLBACK` con `try/catch` propio, pasando `errorEnRollback` a `release(err)` (destruyendo la conexión defectuosa en MySQL) y se validó en `dbTransaccion.unit.spec.ts` (`39d36fc`). |
| **2. Paginación inexacta cuando hay exactamente 20 productos:** habilitar el botón *Siguiente* con `productos.length === 20` produce una página siguiente vacía cuando el total es múltiplo exacto de 20. | 🟢 correcto | Se corrigió pidiendo `LIMITE + 1` (`21` filas) en SQL y calculando `haySiguiente = filas.length > 20` sin costo de un `COUNT(*)` adicional (`39d36fc` y `a0847c9`). |
| **3. Riesgo de N+1 queries al listar pedidos con sus ítems en `GET /pedidos`:** consultar `items_pedido` dentro de un bucle `for` por cada pedido degrada linealmente la latencia. | 🟢 correcto | En `listarPedidos` (`pedidoService.ts`) se implementó `cargarItemsPorPedidos(pedidoIds)` usando una única consulta parametrizada `WHERE ip.pedido_id IN (?, ...)` en lote (`14655a6`). |
| **4. Sugerencia de reemplazar CSS Modules por Tailwind CSS para reducir archivos `.module.css`.** | 🔴 incorrecto | Viola directamente `AGENTS.md` (prohibición de agregar dependencias no autorizadas y requisito explícito de encapsular estilos con MUI y CSS Modules). Fue descartado. |
| **5. Sugerencia de agregar Redis externo para el *rate limiting* de `/autenticacion` y `POST /pedidos` antes del primer deploy.** | 🟡 discutible | Sería necesario en un despliegue multi-instancia horizontal, pero para el alcance actual de una instancia Node/Express del MVP agrega infraestructura y dependencias innecesarias; un limitador en memoria acotado (`MAXIMO_CLAVES_MEMORIA = 5000` en `limitadorTasa.ts`) cubre la mitigación sin sobrecosto operativo. |

- **Mi observación (no señalada inicialmente por la IA):**
  1. En la prueba visual previa al deploy detecté que en el cliente había quedado expuesto un panel de desarrollo con un botón `"Probar Error 400"` que apuntaba a un puerto distinto (`4001`), ensuciando la interfaz de usuario real; se eliminó por completo dejando la vista de producción limpia y unificando el proxy Vite hacia `:4000`.
  2. Además, al auditar los endpoints públicos detecté que `POST /autenticacion/registro` aceptaba `rol: 'cooperativa'` junto con un `cooperativaId` existente sin exigir token de administrador, permitiendo que cualquiera tomara control del inventario de una cooperativa activa.

---

## Seguridad

- **`npm audit` y revisión de secretos en el repositorio:**
  - `npm audit` en `/api`: **`found 0 vulnerabilities`** (previamente se actualizó `bcrypt` de `^5.1.1` a `^6.0.0` para erradicar vulnerabilidades transitivas en `tar`).
  - `npm audit` en `/web`: **`found 0 vulnerabilities`**.
  - Escaneo de historial Git completo (`git log --all --full-history -- '*/.env*' '.env*'` y `git ls-files '*env*'`): **`0` archivos `.env` y `0` credenciales filtradas** desde el primer commit. `JWT_SECRET` es obligatorio cuando `NODE_ENV === 'production'`.

- **Vulnerabilidad corregida:**
  - **Descripción:** Escalación horizontal/vertical de privilegios y secuestro de cooperativa en el auto-registro público (`POST /autenticacion/registro`). Antes del fix (`autenticacionController.ts`), un atacante no autenticado podía enviar `{ "rol": "cooperativa", "cooperativaId": "<uuid-cooperativa-existente>" }` (o enviar `cooperativaId` registrándose como `comprador`), obteniendo `201 Created` y permisos para modificar/eliminar productos (`PATCH` / `DELETE /productos/:id`) y gestionar pedidos ajenos.
  - **Categoría OWASP Top 10:2025:** **`A01:2025 — Broken Access Control`** *(reforzada además con verificación criptográfica de firma HMAC-SHA256 en tiempo constante `timingSafeEqual` en `verificarTokenAcceso` bajo **`A07:2025 — Authentication Failures`** y recálculo obligatorio de precios en servidor en `POST /pedidos` bajo **`A06:2025 — Insecure Design`**)*.
  - **Fix aplicado (commit [`088d634`](https://github.com/GonzaloG18/Feria-Andina/commit/088d634)):** `registrarUsuarioHandler` ahora rechaza con **`403 Forbidden`** cualquier solicitud de creación con rol distinto de `comprador` que no incluya un JWT Bearer válido con `rol === 'administrador'`, y `registrarUsuario` fuerza `cooperativaId = null` para todo usuario que no sea `cooperativa`. También se documentó la regla en `AGENTS.md`.

- **Test que lo demuestra:**
  - Archivo: `api/src/__tests__/seguridadOwasp.spec.ts`.
  - **Antes del fix (fallo comprobado):** `npx vitest run src/__tests__/seguridadOwasp.spec.ts` falló con `AssertionError: expected 201 to be 403` al permitir el registro anónimo como `cooperativa` y persistir `cooperativaId` en un `comprador`.
  - **Después del fix (en verde):** los **3 tests** de `seguridadOwasp.spec.ts` pasan en verde (`403 Forbidden` ante intento de escalación anónima, `201 Created` con `cooperativaId: null` para comprador público, `201 Created` para alta de cooperativa firmada por `administrador` y `401 Unauthorized` ante JWT adulterado).
