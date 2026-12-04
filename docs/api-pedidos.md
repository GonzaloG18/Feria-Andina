# Especificación de la API de Pedidos · Feria Andina

Documento técnico de arquitectura, modelo relacional, contratos HTTP y reglas de seguridad para el módulo `/pedidos` de **Feria Andina** (`/api`).

---

## 1. Modelo de datos (PostgreSQL)

### 1.1 `cooperativas`

| Atributo | Tipo PostgreSQL | Clave / Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` | Identificador único de la cooperativa. |
| `nombre` | `VARCHAR(150)` | `NOT NULL`, `UNIQUE` | Nombre oficial de la cooperativa. |
| `region` | `VARCHAR(100)` | `NOT NULL` | Región o provincia de origen. |
| `activa` | `BOOLEAN` | `NOT NULL`, `DEFAULT true` | Habilita publicar productos y recibir pedidos. |
| `creada_en` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Fecha de alta. |

### 1.2 `productos`

| Atributo | Tipo PostgreSQL | Clave / Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` | Identificador único del producto. |
| `cooperativa_id` | `UUID` | **FK** -> `cooperativas(id) ON DELETE RESTRICT`, `NOT NULL` | Cooperativa propietaria del artículo. |
| `nombre` | `VARCHAR(150)` | `NOT NULL` | Nombre comercial. |
| `descripcion` | `TEXT` | `NOT NULL`, `DEFAULT ''` | Detalle del producto. |
| `precio_unitario` | `NUMERIC(12, 2)` | `NOT NULL`, `CHECK (precio_unitario > 0)` | Precio actual por unidad de venta. |
| `stock` | `INTEGER` | `NOT NULL`, `CHECK (stock >= 0)` | Inventario disponible. |
| `unidad` | `VARCHAR(40)` | `NOT NULL` | Unidad de medida (`kg`, `unidad`, etc.). |
| `activo` | `BOOLEAN` | `NOT NULL`, `DEFAULT true` | Disponibilidad en catálogo. |

### 1.3 `pedidos` y `items_pedido`

**Cabecera `pedidos`:**

| Atributo | Tipo PostgreSQL | Clave / Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` | Identificador único del pedido. |
| `comprador_id` | `UUID` | **FK** -> `usuarios(id) ON DELETE RESTRICT`, `NOT NULL` | Usuario comprador autenticado. |
| `cooperativa_id` | `UUID` | **FK** -> `cooperativas(id) ON DELETE RESTRICT`, `NOT NULL` | Cooperativa única receptora del pedido. |
| `estado` | `VARCHAR(20)` | `NOT NULL`, `DEFAULT 'pendiente'` | `pendiente`, `confirmado`, `enviado`, `entregado`, `cancelado`. |
| `total` | `NUMERIC(12, 2)` | `NOT NULL`, `CHECK (total >= 0)` | Suma de subtotales de `items_pedido`. |
| `creado_en` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Fecha de creación. |

**Detalle `items_pedido`:**

| Atributo | Tipo PostgreSQL | Clave / Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` | Identificador de la línea. |
| `pedido_id` | `UUID` | **FK** -> `pedidos(id) ON DELETE CASCADE`, `NOT NULL` | Pedido padre (`UNIQUE (pedido_id, producto_id)`). |
| `producto_id` | `UUID` | **FK** -> `productos(id) ON DELETE RESTRICT`, `NOT NULL` | Producto solicitado. |
| `cantidad` | `INTEGER` | `NOT NULL`, `CHECK (cantidad > 0)` | Cantidad entera positiva. |
| `precio_unitario` | `NUMERIC(12, 2)` | `NOT NULL`, `CHECK (precio_unitario > 0)` | Precio histórico congelado al momento de la compra. |

### 1.4 Cardinalidad

- `cooperativas (1) ─── (0..N) productos`
- `cooperativas (1) ─── (0..N) pedidos`
- `pedidos (1) ─── (1..N) items_pedido`
- `productos (1) ─── (0..N) items_pedido` *(resuelve `pedidos N : M productos`)*

---

## 2. Contrato de endpoints REST

Todas las rutas requieren encabezado `Authorization: Bearer <token>` y devuelven errores con formato `{ "error": "..." }`.

### 2.1 `POST /pedidos` — Crear pedido

- **Roles permitidos:** `comprador`, `administrador`.
- **Request Body:**
  ```json
  {
    "cooperativaId": "c4f1a8e0-7b21-4d9a-9c12-08a5f31e2b10",
    "items": [
      { "productoId": "9a7d21b4-3e10-48f5-b102-6c8e901a4f33", "cantidad": 3 }
    ]
  }
  ```
- **Response (`201 Created`):**
  ```json
  {
    "pedido": {
      "id": "f81d4fae-7dec-41d0-a765-00a0c91e6bf6",
      "compradorId": "2b91e4c0-11a8-4f32-8d19-74e2a09c5512",
      "cooperativaId": "c4f1a8e0-7b21-4d9a-9c12-08a5f31e2b10",
      "estado": "pendiente",
      "total": 9600,
      "creadoEn": "2026-12-04T04:15:00.000Z",
      "items": [
        {
          "id": "11a4b8c2-9f01-4e73-8a11-3c5d7e9f0123",
          "productoId": "9a7d21b4-3e10-48f5-b102-6c8e901a4f33",
          "cantidad": 3,
          "precioUnitario": 3200,
          "subtotal": 9600
        }
      ]
    }
  }
  ```
- **Errores:** `400` (payload inválido, productos duplicados o de otra cooperativa), `401`, `403`, `404` (cooperativa/producto inexistente o inactiva), `409` (stock insuficiente).

### 2.2 `GET /pedidos` — Listar y filtrar pedidos

- **Query opcionales:** `estado`, `cooperativaId`, `pagina` (`>= 1`), `limite` (`1..100`).
- **Alcance automático por rol (anti-IDOR):**
  - `comprador`: solo pedidos donde `compradorId === usuario.id`.
  - `cooperativa`: solo pedidos donde `cooperativaId === usuario.cooperativaId`.
  - `administrador`: visibilidad completa.
- **Response (`200 OK`):** `{ "pedidos": [...], "paginacion": { "pagina": 1, "limite": 20, "totalRegistros": 1, "totalPaginas": 1 } }`.
- **Errores:** `400` (filtro o paginación inválida), `401`, `403`.

### 2.3 `GET /pedidos/:id` — Consultar detalle por ID

- **Response (`200 OK`):** `{ "pedido": { ..., "items": [{ "id", "productoId", "nombreProducto", "unidad", "cantidad", "precioUnitario", "subtotal" }] } }`.
- **Errores:** `400`, `401`, `403` (pedido ajeno al comprador o a la cooperativa), `404`.

### 2.4 `PATCH /pedidos/:id/estado` — Cambiar estado del pedido

- **Request Body:** `{ "estado": "confirmado" }`
- **Response (`200 OK`):** `{ "pedido": { ... } }`
- **Errores:** `400` (`estado` inválido), `401`, `403` (transición no autorizada para el rol o recurso ajeno), `404`, `409` (transición de estado inválida).

---

## 3. Estructura del proyecto en Express (`/api`)

La arquitectura separa transporte HTTP, validación estructural, control de acceso y lógica transaccional de dominio:

```text
api/src/
├── server.ts                         # Arranque HTTP y apagado ordenado (SIGTERM/SIGINT)
├── app.ts                            # helmet, cors, express.json y montaje de routers
├── config/
│   └── db.ts                         # Pool PostgreSQL, consultar() y ejecutarEnTransaccion()
├── types/
│   └── dominio.ts                    # Tipos estrictos del dominio en español
├── routes/
│   ├── pedidoRoutes.ts               # Enrutamiento declarativo y cadena de middlewares
│   ├── productoRoutes.ts
│   ├── cooperativaRoutes.ts
│   └── autenticacionRoutes.ts
├── validators/
│   ├── comunValidator.ts             # leerCuerpoObjeto() y leerParametroObligatorio()
│   └── pedidoValidator.ts            # validarCrearPedido, validarCambioEstadoPedido, validarFiltrosPedidos
├── middlewares/
│   ├── autenticacion.ts              # requerirAutenticacion, requerirRol, requerirCooperativa
│   └── errores.ts                    # ErrorAplicacion y manejadorErrores centralizado
├── controllers/
│   ├── pedidoController.ts           # Adaptadores HTTP (req -> DTO -> service -> res)
│   ├── productoController.ts
│   ├── cooperativaController.ts
│   └── autenticacionController.ts
├── services/
│   ├── pedidoService.ts              # Reglas de negocio, anti-IDOR, estados y stock transaccional
│   ├── productoService.ts
│   ├── cooperativaService.ts
│   └── autenticacionService.ts
└── utils/
    ├── seguridad.ts                  # Hashing y verificación asíncrona con bcrypt
    └── validacion.ts                 # Re-exportación compatible de validadores comunes
```

### Flujo de una petición (`POST /pedidos`)

1. `app.ts` aplica `helmet()`, `cors()` y `express.json({ limit: '100kb' })`.
2. `pedidoRoutes.ts` dirige la petición a `requerirAutenticacion` -> `requerirRol('comprador', 'administrador')` -> `validarCrearPedido` -> `crearPedidoHandler`.
3. `pedidoValidator.ts` valida formato estructural (`cooperativaId` no vacío y arreglo `items` válido) antes de tocar el controlador.
4. `pedidoController.ts` toma `compradorId` desde `req.usuario.id`, invoca `pedidoService.crearPedido(...)` y responde `201 Created`.
5. Cualquier fallo de validación o regla de negocio lanza `ErrorAplicacion` hacia `next(error)` y se resuelve en `manejadorErrores` (`middlewares/errores.ts`) con formato uniforme `{ "error": "..." }`.

---

## 4. Reglas de negocio, concurrencia y seguridad

1. **Máquina de estados estricta (`esTransicionEstadoValida`):**
   - `pendiente` -> `confirmado` | `cancelado`
   - `confirmado` -> `enviado` | `cancelado`
   - `enviado` -> `entregado`
   - `entregado` y `cancelado` son estados finales inmutables.
2. **Permisos granulares por transición (`puedeUsuarioCambiarEstadoPedido`):**
   - Un `comprador` únicamente puede pasar su propio pedido de `pendiente` a `cancelado` (no puede auto-confirmar ni marcar `enviado`/`entregado`).
   - Una `cooperativa` solo opera sobre pedidos asociados a su `cooperativaId`.
3. **Prevención de sobreventa e interbloqueos (*deadlocks*):**
   - `crearPedido` ordena los ítems alfabéticamente por `productoId` antes de ejecutar `SELECT ... FOR UPDATE` dentro de una transacción PostgreSQL, garantizando orden determinista de bloqueo ante compras concurrentes.
4. **Restitución atómica de inventario:**
   - Cuando un pedido pasa a `cancelado` desde `pendiente` o `confirmado`, `cambiarEstadoPedido` bloquea la cabecera (`FOR UPDATE`) y devuelve el `stock` de todos sus ítems en la misma transacción.
