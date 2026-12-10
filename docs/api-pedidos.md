# Especificación Técnica · API de Pedidos (Feria Andina)

> **Actualización de motor SQL (`feat/mysql`):** La implementación vigente en `/api` migró el driver de base de datos a **MySQL 8.0+** (`mysql2 ^3.11.5`, consultas parametrizadas con `?`, `CHAR(36)` UUID y `DECIMAL(12, 2)`), conservando íntegramente las entidades, relaciones, contratos HTTP y bloqueos transaccionales `SELECT ... FOR UPDATE` aquí especificados. Ver esquema físico en [schema.mysql.sql](../api/sql/schema.mysql.sql) y detalle de seguridad en [carrito-seguridad-mysql.md](./carrito-seguridad-mysql.md).

Documento maestro de diseño para la gestión de pedidos de cooperativas en **Feria Andina**, construido sobre **Node.js (`>= 22.0.0`)**, **Express (`^4.21.1`)** y **TypeScript estricto (`^5.6.3`)**.

---

## 1. Modelo de datos

El modelo relacional se compone de tres entidades principales (`cooperativas`, `productos`, `pedidos`) más la entidad asociativa de detalle (`items_pedido`), que resuelve la relación muchos a muchos entre pedidos y productos preservando el precio histórico de cada compra.

### 1.1 Entidad `cooperativas`

Representa a cada organización productora habilitada para publicar catálogo y recibir pedidos.

| Atributo | Tipo PostgreSQL | Tipo TypeScript | Clave / Restricciones | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `string` | **PK**, `DEFAULT gen_random_uuid()` | Identificador único de la cooperativa. |
| `nombre` | `VARCHAR(150)` | `string` | `NOT NULL`, `UNIQUE` | Nombre oficial de la cooperativa. |
| `region` | `VARCHAR(100)` | `string` | `NOT NULL` | Región o provincia de origen (ej. Jujuy, Salta, Yungas). |
| `activa` | `BOOLEAN` | `boolean` | `NOT NULL`, `DEFAULT true` | Habilita publicar catálogo y recibir nuevos pedidos. |
| `creada_en` | `TIMESTAMPTZ` | `string` (ISO 8601) | `NOT NULL`, `DEFAULT NOW()` | Fecha y hora de alta. |

### 1.2 Entidad `productos`

Representa cada artículo comercializado por una cooperativa específica, con control de inventario.

| Atributo | Tipo PostgreSQL | Tipo TypeScript | Clave / Restricciones | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `string` | **PK**, `DEFAULT gen_random_uuid()` | Identificador único del producto. |
| `cooperativa_id` | `UUID` | `string` | **FK** -> `cooperativas(id) ON DELETE RESTRICT`, `NOT NULL` | Cooperativa productora propietaria del artículo. |
| `nombre` | `VARCHAR(150)` | `string` | `NOT NULL` | Nombre comercial del producto. |
| `descripcion` | `TEXT` | `string` | `NOT NULL`, `DEFAULT ''` | Detalle de origen, variedad o elaboración. |
| `precio_unitario` | `NUMERIC(12, 2)` | `number` | `NOT NULL`, `CHECK (precio_unitario > 0)` | Precio vigente por unidad de venta. |
| `stock` | `INTEGER` | `number` | `NOT NULL`, `CHECK (stock >= 0)` | Cantidad disponible actual en inventario. |
| `unidad` | `VARCHAR(40)` | `string` | `NOT NULL` | Unidad comercial (`kg`, `unidad`, `frasco 500g`, etc.). |
| `activo` | `BOOLEAN` | `boolean` | `NOT NULL`, `DEFAULT true` | Permite pausar un producto sin borrar el historial de pedidos. |

### 1.3 Entidad `pedidos` y detalle `items_pedido`

Cada pedido agrupa la compra de un comprador hacia **una única cooperativa**, garantizando despacho y liquidación independientes por organización.

#### Cabecera `pedidos`

| Atributo | Tipo PostgreSQL | Tipo TypeScript | Clave / Restricciones | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `string` | **PK**, `DEFAULT gen_random_uuid()` | Identificador único del pedido. |
| `comprador_id` | `UUID` | `string` | **FK** -> `usuarios(id) ON DELETE RESTRICT`, `NOT NULL` | Usuario comprador autenticado que emite la orden. |
| `cooperativa_id` | `UUID` | `string` | **FK** -> `cooperativas(id) ON DELETE RESTRICT`, `NOT NULL` | Cooperativa receptora (todos los ítems deben pertenecerle). |
| `estado` | `VARCHAR(20)` | `EstadoPedido` | `NOT NULL`, `DEFAULT 'pendiente'`, `CHECK` sobre estados válidos | Estado actual del ciclo de vida del pedido. |
| `total` | `NUMERIC(12, 2)` | `number` | `NOT NULL`, `CHECK (total >= 0)` | Suma total de los subtotales de `items_pedido`. |
| `creado_en` | `TIMESTAMPTZ` | `string` (ISO 8601) | `NOT NULL`, `DEFAULT NOW()` | Fecha y hora de creación del pedido. |
| `actualizado_en` | `TIMESTAMPTZ` | `string` (ISO 8601) | `NOT NULL`, `DEFAULT NOW()` | Fecha y hora del último cambio de estado. |

#### Detalle `items_pedido`

| Atributo | Tipo PostgreSQL | Tipo TypeScript | Clave / Restricciones | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `string` | **PK**, `DEFAULT gen_random_uuid()` | Identificador único de la línea de pedido. |
| `pedido_id` | `UUID` | `string` | **FK** -> `pedidos(id) ON DELETE CASCADE`, `NOT NULL` | Pedido padre (`UNIQUE (pedido_id, producto_id)`). |
| `producto_id` | `UUID` | `string` | **FK** -> `productos(id) ON DELETE RESTRICT`, `NOT NULL` | Producto adquirido. |
| `cantidad` | `INTEGER` | `number` | `NOT NULL`, `CHECK (cantidad > 0)` | Unidades enteras solicitadas. |
| `precio_unitario` | `NUMERIC(12, 2)` | `number` | `NOT NULL`, `CHECK (precio_unitario > 0)` | *Snapshot* inmutable del precio al momento de crear el pedido. |
| `subtotal` | `NUMERIC(12, 2)` | `number` | `GENERATED ALWAYS AS (cantidad * precio_unitario) STORED` | Importe calculado de la línea (`cantidad * precio_unitario`). |

#### Estados posibles del pedido (`EstadoPedido`) y transiciones

1. **`pendiente`:** pedido registrado y stock descontado; admite transición a `confirmado` o `cancelado`.
2. **`confirmado`:** aceptado por la cooperativa; admite transición a `enviado` o `cancelado`.
3. **`enviado`:** en tránsito hacia el comprador; admite transición únicamente a `entregado`.
4. **`entregado`:** recepción finalizada *(estado terminal inmutable)*.
5. **`cancelado`:** orden anulada desde `pendiente` o `confirmado` con restitución automática de stock *(estado terminal inmutable)*.

### 1.4 Cardinalidad de las relaciones

- **`cooperativas` (1) ─── (0..N) `productos`:** una cooperativa ofrece cero o muchos productos; cada producto pertenece a una sola cooperativa.
- **`cooperativas` (1) ─── (0..N) `pedidos`:** una cooperativa recibe cero o muchos pedidos; cada pedido corresponde a una sola cooperativa.
- **`pedidos` (1) ─── (1..N) `items_pedido`:** todo pedido contiene al menos un ítem de detalle y puede tener muchos; cada ítem pertenece a un único pedido.
- **`productos` (1) ─── (0..N) `items_pedido`:** resuelve la relación `pedidos (N) : (M) productos`, permitiendo que un producto figure en múltiples pedidos históricos (máximo una línea por pedido gracias a `UNIQUE (pedido_id, producto_id)`).

---

## 2. Contrato de endpoints

Todas las rutas operan bajo `/pedidos`, utilizan `Content-Type: application/json`, exigen encabezado `Authorization: Bearer <token>` y devuelven errores con la estructura uniforme:

```json
{
  "error": "Descripción legible del problema."
}
```

*Convención de nomenclatura JSON:* las columnas `snake_case` de PostgreSQL (`comprador_id`, `cooperativa_id`, `producto_id`, `precio_unitario`, `creado_en`, `actualizado_en`) se exponen en `camelCase` (`compradorId`, `cooperativaId`, `productoId`, `precioUnitario`, `creadoEn`, `actualizadoEn`) en todos los payloads y respuestas de la API.

### 2.1 Crear un pedido

- **Método y ruta:** `POST /pedidos`
- **Roles autorizados:** `comprador`, `administrador` (`compradorId` se toma del usuario autenticado en el token, nunca del body).
- **Parámetros de ruta o query:** No aplican.
- **Request Body:**
  ```json
  {
    "cooperativaId": "c4f1a8e0-7b21-4d9a-9c12-08a5f31e2b10",
    "items": [
      {
        "productoId": "9a7d21b4-3e10-48f5-b102-6c8e901a4f33",
        "cantidad": 3
      },
      {
        "productoId": "5e20c9a1-84d2-41b7-9f05-12d4b78c6e91",
        "cantidad": 2
      }
    ]
  }
  ```
- **Response exitosa (`201 Created`):**
  ```json
  {
    "pedido": {
      "id": "f81d4fae-7dec-41d0-a765-00a0c91e6bf6",
      "compradorId": "2b91e4c0-11a8-4f32-8d19-74e2a09c5512",
      "cooperativaId": "c4f1a8e0-7b21-4d9a-9c12-08a5f31e2b10",
      "estado": "pendiente",
      "total": 18600.00,
      "creadoEn": "2026-12-04T04:15:00.000Z",
      "actualizadoEn": "2026-12-04T04:15:00.000Z",
      "items": [
        {
          "id": "11a4b8c2-9f01-4e73-8a11-3c5d7e9f0123",
          "productoId": "9a7d21b4-3e10-48f5-b102-6c8e901a4f33",
          "cantidad": 3,
          "precioUnitario": 3200.00,
          "subtotal": 9600.00
        },
        {
          "id": "22b5c9d3-0a12-4f84-9b22-4d6e8f0a1234",
          "productoId": "5e20c9a1-84d2-41b7-9f05-12d4b78c6e91",
          "cantidad": 2,
          "precioUnitario": 4500.00,
          "subtotal": 9000.00
        }
      ]
    }
  }
  ```
- **Respuestas de error:** `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `500 Internal Server Error` *(ver detalle exacto en Sección 4.1)*.

### 2.2 Consultar listado general y filtrado de pedidos

- **Método y ruta:** `GET /pedidos`
- **Visibilidad por rol:**
  - `comprador`: solo sus propios pedidos (`compradorId = usuario.id`).
  - `cooperativa`: solo pedidos dirigidos a su cooperativa (`cooperativaId = usuario.cooperativaId`).
  - `administrador`: visibilidad completa.
- **Parámetros Query (opcionales):**
  - `estado`: `pendiente` | `confirmado` | `enviado` | `entregado` | `cancelado`
  - `cooperativaId`: `UUID` (aplicable para `comprador` y `administrador`)
  - `desde`: fecha ISO 8601 (`creadoEn >= desde`)
  - `hasta`: fecha ISO 8601 (`creadoEn <= hasta`)
  - `pagina`: entero `>= 1` (por defecto `1`)
  - `limite`: entero entre `1` y `100` (por defecto `20`)
- **Request Body:** No aplica.
- **Response exitosa (`200 OK`):**
  ```json
  {
    "pedidos": [
      {
        "id": "f81d4fae-7dec-41d0-a765-00a0c91e6bf6",
        "compradorId": "2b91e4c0-11a8-4f32-8d19-74e2a09c5512",
        "cooperativaId": "c4f1a8e0-7b21-4d9a-9c12-08a5f31e2b10",
        "estado": "pendiente",
        "total": 18600.00,
        "creadoEn": "2026-12-04T04:15:00.000Z",
        "actualizadoEn": "2026-12-04T04:15:00.000Z"
      }
    ],
    "paginacion": {
      "pagina": 1,
      "limite": 20,
      "totalRegistros": 1,
      "totalPaginas": 1
    }
  }
  ```
- **Respuestas de error:** `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `500 Internal Server Error` *(ver detalle en Sección 4.2)*.

### 2.3 Consultar detalle de un pedido por ID

- **Método y ruta:** `GET /pedidos/:id`
- **Parámetros de ruta:** `id` (`UUID`, obligatorio).
- **Request Body:** No aplica.
- **Response exitosa (`200 OK`):**
  ```json
  {
    "pedido": {
      "id": "f81d4fae-7dec-41d0-a765-00a0c91e6bf6",
      "compradorId": "2b91e4c0-11a8-4f32-8d19-74e2a09c5512",
      "cooperativaId": "c4f1a8e0-7b21-4d9a-9c12-08a5f31e2b10",
      "estado": "confirmado",
      "total": 18600.00,
      "creadoEn": "2026-12-04T04:15:00.000Z",
      "actualizadoEn": "2026-12-04T04:30:00.000Z",
      "items": [
        {
          "id": "11a4b8c2-9f01-4e73-8a11-3c5d7e9f0123",
          "productoId": "9a7d21b4-3e10-48f5-b102-6c8e901a4f33",
          "nombreProducto": "Quinua Real Orgánica",
          "unidad": "kg",
          "cantidad": 3,
          "precioUnitario": 3200.00,
          "subtotal": 9600.00
        }
      ]
    }
  }
  ```
- **Respuestas de error:** `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `500 Internal Server Error` *(ver detalle en Sección 4.3)*.

### 2.4 Cambiar el estado de un pedido

- **Método y ruta:** `PATCH /pedidos/:id/estado`
- **Parámetros de ruta:** `id` (`UUID`, obligatorio).
- **Request Body:**
  ```json
  {
    "estado": "confirmado"
  }
  ```
- **Response exitosa (`200 OK`):**
  ```json
  {
    "pedido": {
      "id": "f81d4fae-7dec-41d0-a765-00a0c91e6bf6",
      "compradorId": "2b91e4c0-11a8-4f32-8d19-74e2a09c5512",
      "cooperativaId": "c4f1a8e0-7b21-4d9a-9c12-08a5f31e2b10",
      "estado": "confirmado",
      "total": 18600.00,
      "creadoEn": "2026-12-04T04:15:00.000Z",
      "actualizadoEn": "2026-12-04T04:30:00.000Z"
    }
  }
  ```
- **Respuestas de error:** `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `500 Internal Server Error` *(ver detalle en Sección 4.4)*.

---

## 3. Estructura del proyecto en Express (`/api`)

### 3.1 Árbol de directorios

```text
api/
├── package.json
├── tsconfig.json
├── eslint.config.mjs
└── src/
    ├── server.ts                         # Arranque HTTP y señales SIGTERM/SIGINT
    ├── app.ts                            # helmet, cors, express.json y montaje de routers
    ├── config/
    │   └── db.ts                         # Pool PostgreSQL, consultar() y ejecutarEnTransaccion()
    ├── types/
    │   └── dominio.ts                    # Interfaces estrictas (Cooperativa, Producto, Pedido, EstadoPedido)
    ├── routes/
    │   ├── pedidoRoutes.ts               # Endpoints /pedidos y cadena declarativa de middlewares
    │   ├── productoRoutes.ts             # Endpoints /productos
    │   ├── cooperativaRoutes.ts          # Endpoints /cooperativas
    │   └── autenticacionRoutes.ts        # Endpoints /autenticacion
    ├── validators/
    │   ├── comunValidator.ts             # leerCuerpoObjeto() y leerParametroObligatorio()
    │   └── pedidoValidator.ts            # validarCrearPedido, validarFiltrosPedidos, validarCambioEstadoPedido
    ├── middlewares/
    │   ├── autenticacion.ts              # requerirAutenticacion, requerirRol, requerirCooperativa
    │   └── errores.ts                    # ErrorAplicacion y manejadorErrores centralizado
    ├── controllers/
    │   ├── pedidoController.ts           # Adaptador HTTP (req/res/next) para /pedidos
    │   ├── productoController.ts         # Adaptador HTTP para /productos
    │   ├── cooperativaController.ts      # Adaptador HTTP para /cooperativas
    │   └── autenticacionController.ts    # Adaptador HTTP para /autenticacion
    ├── services/
    │   ├── pedidoService.ts              # Reglas de negocio, anti-IDOR, estados y stock transaccional
    │   ├── productoService.ts            # Reglas de catálogo e inventario
    │   ├── cooperativaService.ts         # Reglas de vigencia y alta de cooperativas
    │   └── autenticacionService.ts       # Registro y verificación de credenciales
    ├── utils/
    │   ├── seguridad.ts                  # Hashing y comparación asíncrona con bcrypt
    │   └── validacion.ts                 # Re-exportación compatible de validadores comunes
    └── __tests__/
        └── apiSeguridad.test.ts          # Pruebas automatizadas con node:test
```

### 3.2 Responsabilidad por capa

| Capa | Responsabilidad |
| :--- | :--- |
| **`routes/`** | Declarar el verbo HTTP y la ruta encadenando middlewares de autenticación, autorización de rol, validadores y controlador. |
| **`validators/`** | Validar tipos y estructura de `params`, `query` y `body` (sin `any` y sin consultas SQL), rechazando entradas inválidas con `400`. |
| **`middlewares/autenticacion.ts`** | Verificar el encabezado `Bearer`, inyectar `req.usuario` (`id`, `rol`, `cooperativaId`) y cortar con `401` o `403`. |
| **`controllers/`** | Extraer los datos validados de `req`, invocar el servicio correspondiente, responder `200`/`201` y enviar errores a `next(error)`. |
| **`services/`** | Ejecutar reglas de negocio desacopladas de Express: propiedad anti-IDOR, transiciones de `EstadoPedido`, transacciones SQL, bloqueo `FOR UPDATE`, cálculo de `total` y restitución de stock. |
| **`config/db.ts`** | Gestionar el pool de conexiones `pg`, consultas parametrizadas (`$1, $2`) y bloques transaccionales `BEGIN` / `COMMIT` / `ROLLBACK`. |
| **`middlewares/errores.ts`** | Capturar toda instancia de `ErrorAplicacion` o error inesperado y emitir `{ "error": "..." }` ocultando *stack traces* en producción. |

### 3.3 Flujo de una petición (`POST /pedidos`)

```text
Cliente HTTP -> app.ts (helmet, cors, json 100kb)
  -> pedidoRoutes.ts (POST '/')
  -> requerirAutenticacion + requerirRol('comprador', 'administrador') [401 / 403]
  -> validarCrearPedido (pedidoValidator.ts) [400 si falla formato]
  -> crearPedidoHandler (pedidoController.ts)
  -> crearPedido (pedidoService.ts) + ejecutarEnTransaccion (db.ts)
       1. Verifica cooperativa activa [404]
       2. Ordena ítems por productoId y bloquea filas con SELECT ... FOR UPDATE [404]
       3. Valida pertenencia de productos a cooperativaId [400] y stock suficiente [409]
       4. Descuenta stock e inserta cabecera en pedidos + líneas en items_pedido
       5. COMMIT -> 201 Created { pedido }
  -> Ante cualquier error: ROLLBACK automático -> next(error) -> manejadorErrores
```

---

## 4. Validaciones y matriz de errores

### 4.1 `POST /pedidos` — Crear un pedido

| Origen / Capa | Campo / Regla | Validación aplicada | Código HTTP | Condición de disparo |
| :--- | :--- | :--- | :---: | :--- |
| `headers` (`autenticacion`) | `Authorization` | Prefijo `Bearer ` y sesión verificada | **`401`** | Token ausente, vacío o expirado. |
| `autenticacion` | `usuario.rol` | Rol en `['comprador', 'administrador']` | **`403`** | Un usuario con rol `cooperativa` intenta crear un pedido de compra. |
| `body` (`pedidoValidator`) | Raíz JSON | Objeto plano no nulo (`<= 100kb`) | **`400`** | Body nulo, arreglo, primitivo o JSON malformado. |
| `body` (`pedidoValidator`) | `cooperativaId` | `string` obligatorio con formato `UUID` | **`400`** | `cooperativaId` faltante, vacío o con formato inválido. |
| `body` (`pedidoValidator`) | `items` | Arreglo obligatorio (`length >= 1`) sin `productoId` repetidos | **`400`** | `items` vacío, no es arreglo o repite un mismo `productoId`. |
| `body` (`pedidoValidator`) | `items[].productoId` / `cantidad` | `productoId` UUID no vacío; `cantidad` entero `>= 1` | **`400`** | `cantidad <= 0`, decimal, no numérico o `productoId` vacío. |
| Negocio (`pedidoService`) | Vigencia de cooperativa | `cooperativas.id` existe y `activa = true` | **`404`** | La cooperativa indicada no existe o está inactiva. |
| Negocio (`pedidoService`) | Existencia de productos | Cada `productos.id` existe (`SELECT ... FOR UPDATE`) | **`404`** | Alguno de los `productoId` solicitados no existe. |
| Negocio (`pedidoService`) | Coherencia de cooperativa | `producto.cooperativa_id === body.cooperativaId` | **`400`** | Se incluyen productos pertenecientes a otra cooperativa. |
| Negocio (`pedidoService`) | Stock disponible | `producto.stock >= item.cantidad` bajo bloqueo transaccional | **`409`** | Stock insuficiente al momento de reservar inventario. |
| Infraestructura (`errores`) | Transacción PostgreSQL | `COMMIT` o `ROLLBACK` automático | **`500`** | Fallo inesperado de conexión o motor PostgreSQL. |

### 4.2 `GET /pedidos` — Consultar listado general y filtrado

| Origen / Capa | Campo / Regla | Validación aplicada | Código HTTP | Condición de disparo |
| :--- | :--- | :--- | :---: | :--- |
| `headers` (`autenticacion`) | `Authorization` | `Bearer <token>` válido | **`401`** | Petición sin credenciales válidas. |
| Negocio (`pedidoService`) | `usuario.cooperativaId` | Obligatorio cuando `usuario.rol === 'cooperativa'` | **`403`** | Usuario de rol `cooperativa` sin cooperativa asociada. |
| `query` (`pedidoValidator`) | `estado` *(opcional)* | En `pendiente \| confirmado \| enviado \| entregado \| cancelado` | **`400`** | Valor de `estado` desconocido. |
| `query` (`pedidoValidator`) | `cooperativaId` *(opcional)* | Cadena con formato `UUID` | **`400`** | UUID malformado en el filtro. |
| `query` (`pedidoValidator`) | `desde` / `hasta` *(opcionales)* | Fechas ISO 8601 válidas con `desde <= hasta` | **`400`** | Fecha inválida o rango temporal invertido. |
| `query` (`pedidoService`) | `pagina` / `limite` *(opcionales)* | `pagina` entero `>= 1`; `limite` entero entre `1` y `100` | **`400`** | Paginación cero, negativa, decimal o `limite > 100`. |
| Infraestructura (`errores`) | Consulta parametrizada | Ejecución en `poolDb` | **`500`** | Error interno al consultar PostgreSQL. |

### 4.3 `GET /pedidos/:id` — Consultar detalle por ID

| Origen / Capa | Campo / Regla | Validación aplicada | Código HTTP | Condición de disparo |
| :--- | :--- | :--- | :---: | :--- |
| `headers` (`autenticacion`) | `Authorization` | `Bearer <token>` válido | **`401`** | Usuario no autenticado. |
| `params` (`pedidoController`) | `:id` | Cadena obligatoria no vacía con formato `UUID` | **`400`** | Parámetro `:id` vacío o con formato UUID inválido. |
| Negocio (`pedidoService`) | Existencia del pedido | Consulta por `pedidos.id = $1` | **`404`** | No existe un pedido con el `id` solicitado. |
| Negocio (`pedidoService`) | Propiedad anti-IDOR (`puedeUsuarioVerPedido`) | `comprador`: `pedido.compradorId === usuario.id`; `cooperativa`: `pedido.cooperativaId === usuario.cooperativaId`; `administrador`: global | **`403`** | Un comprador o cooperativa intenta consultar un pedido ajeno. |
| Infraestructura (`errores`) | Consulta de cabecera + ítems | `INNER JOIN` parametrizado con `productos` | **`500`** | Fallo inesperado en PostgreSQL. |

### 4.4 `PATCH /pedidos/:id/estado` — Cambiar el estado de un pedido

| Origen / Capa | Campo / Regla | Validación aplicada | Código HTTP | Condición de disparo |
| :--- | :--- | :--- | :---: | :--- |
| `headers` (`autenticacion`) | `Authorization` | `Bearer <token>` válido | **`401`** | Petición sin sesión activa. |
| `params` (`pedidoValidator`) | `:id` | Cadena obligatoria con formato `UUID` | **`400`** | Identificador vacío o malformado. |
| `body` (`pedidoValidator`) | `estado` | Objeto plano con `estado` perteneciente a `EstadoPedido` | **`400`** | Body inválido, `estado` ausente o fuera de los 5 estados válidos. |
| Negocio (`pedidoService`) | Existencia del pedido | `SELECT ... FOR UPDATE` sobre `pedidos` por `id` | **`404`** | Pedido inexistente. |
| Negocio (`pedidoService`) | Permiso por rol y recurso (`puedeUsuarioCambiarEstadoPedido`) | `comprador`: solo su pedido y solo de `pendiente` a `cancelado`; `cooperativa`: solo su `cooperativaId`; `administrador`: autorizado | **`403`** | Comprador intenta confirmar/enviar/entregar, cancelar fuera de `pendiente`, o usuario opera sobre pedido ajeno. |
| Negocio (`pedidoService`) | Máquina de estados (`esTransicionEstadoValida`) | `pendiente -> confirmado\|cancelado`, `confirmado -> enviado\|cancelado`, `enviado -> entregado`; `entregado` y `cancelado` son finales | **`409`** | Transición ilegal (ej. `pendiente -> entregado` o mutación sobre pedido `entregado`/`cancelado`). |
| Infraestructura (`errores`) | Transacción + devolución de stock | Actualización de `estado` y restitución atómica de `stock` si pasa a `cancelado` | **`500`** | Error inesperado en PostgreSQL (revierte cambios con `ROLLBACK`). |
