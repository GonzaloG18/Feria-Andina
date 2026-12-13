# Especificación Técnica · Catálogo de Productos (`GET /productos`)

Documentación del endpoint público de consulta paginada de catálogo por cooperativa para **Feria Andina** (`/api`), alineado en tipos (`UUID` + `camelCase`) con el resto del dominio.

---

## Endpoint: `GET /productos`

Devuelve el listado paginado de productos pertenecientes a una cooperativa específica, proyectando las columnas requeridas por el frontend (`id`, `nombre`, `precio`, `stock`, `cooperativaId`) e informando con exactitud si existe una página siguiente (`haySiguiente`).

### 1. Parámetros de consulta (`Query Params`)

| Parámetro | Tipo | Requerido | Valor por defecto | Regla de validación |
| :--- | :--- | :---: | :---: | :--- |
| `cooperativaId` | `UUID` (`string`) | **Sí** | — | Formato UUID estándar normalizado a minúsculas. |
| `pagina` | `integer` (`>= 1`) | No | `1` | Entero positivo estricto mayor o igual a `1`. |

**Ejemplo de solicitud:**
```http
GET /productos?cooperativaId=22222222-2222-4222-8222-222222222222&pagina=1 HTTP/1.1
Accept: application/json
```

---

### 2. Respuestas HTTP

#### `200 OK` — Consulta exitosa

```json
{
  "productos": [
    {
      "id": "33333333-3333-4333-8333-333333333331",
      "nombre": "Quinua Real Orgánica",
      "precio": 3200,
      "stock": 45,
      "cooperativaId": "22222222-2222-4222-8222-222222222222"
    }
  ],
  "paginacion": {
    "cooperativaId": "22222222-2222-4222-8222-222222222222",
    "pagina": 1,
    "porPagina": 20,
    "cantidad": 1,
    "haySiguiente": false
  }
}
```

#### `400 Bad Request` — Parámetros ausentes o inválidos

```json
{
  "error": "El parámetro cooperativaId es obligatorio y debe tener formato UUID válido."
}
```

```json
{
  "error": "El parámetro pagina debe ser un entero positivo mayor o igual a 1."
}
```

---

### 3. Notas de paginación exacta y seguridad SQL

- **Tamaño fijo de página y detección exacta de siguiente página:** El servicio solicita `LIMIT 21` (`porPagina + 1`), devuelve como máximo las primeras `20` filas y establece `haySiguiente = filas.length > 20`, evitando habilitar el botón **Siguiente** cuando una cooperativa tiene exactamente `20` productos.
- **Consulta parametrizada MySQL (`mysql2/promise`):**
  ```sql
  SELECT id, nombre, precio_unitario AS precio, stock, cooperativa_id AS "cooperativaId"
  FROM productos
  WHERE cooperativa_id = ? AND activo = TRUE
  ORDER BY nombre ASC, id ASC
  LIMIT ? OFFSET ?
  ```

---

## Endpoint: `GET /productos/buscar`

Busca productos activos de forma transversal en todas las cooperativas activas (o filtrando por una `cooperativaId`), ordenando primero los productos con stock disponible (`stock > 0`) e informando en `cooperativasConProducto` qué cooperativas comercializan coincidencias y cuántas tienen stock.

- **Query Params opcionales:**
  - `q`: texto de búsqueda (máx. 100 caracteres, insensible a mayúsculas y tildes sobre vocales en español `áéíóúü` conservando `ñ`, y escapando comodines `%` y `_` con `ESCAPE '!'`).
  - `cooperativaId`: UUID válido para acotar a una cooperativa específica.
  - `soloConStock`: `'true' | 'false'` (cuando es `'true'`, filtra `p.stock > 0`).
  - `pagina`: entero positivo `>= 1` (20 por página, default `1`).

---

## Endpoints ABM para Cooperativas (`POST`, `PATCH`, `DELETE /productos`)

Todos los endpoints de modificación requieren `Authorization: Bearer <token_jwt>` con rol `cooperativa` (o `administrador`) y verifican propiedad estricta (`producto.cooperativaId === req.usuario.cooperativaId`, respondiendo `403 Forbidden` ante intentos sobre otra cooperativa):

1. **`POST /productos`**: publica un nuevo producto activo (`nombre`, `precioUnitario`, `stock`, `unidad`, `descripcion`).
2. **`PATCH /productos/:id`**: actualiza stock bajo bloqueo `SELECT ... FOR UPDATE`, aceptando `ajusteStock` relativo (`+1` / `-1`, rechazando con `409 Conflict` si el resultado sería `< 0`) o `stock` absoluto (`0` para marcar `Sin stock`).
3. **`DELETE /productos/:id`**: ejecuta baja lógica (`activo = FALSE`, `stock = 0`) para retirar el producto del catálogo público sin romper el historial de `items_pedido` ni las métricas del Panel de ventas.
