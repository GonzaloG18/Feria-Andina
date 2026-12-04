# Especificación Técnica · Catálogo de Productos (`GET /productos`)

Documentación del endpoint público de consulta paginada de catálogo por cooperativa para **Feria Andina** (`/api`).

---

## Endpoint: `GET /productos`

Devuelve el listado paginado de productos pertenecientes a una cooperativa específica, seleccionando exclusivamente las columnas requeridas por el frontend (`id`, `nombre`, `precio`, `stock`, `cooperativa_id`).

### 1. Parámetros de consulta (`Query Params`)

| Parámetro | Tipo | Requerido | Valor por defecto | Regla de validación |
| :--- | :--- | :---: | :---: | :--- |
| `cooperativaId` | `integer` (`>= 1`) | **Sí** | — | Entero positivo estricto (`/^[1-9]\d*$/`). |
| `pagina` | `integer` (`>= 1`) | No | `1` | Entero positivo estricto mayor o igual a `1`. |

**Ejemplo de solicitud:**
```http
GET /productos?cooperativaId=4&pagina=2 HTTP/1.1
Accept: application/json
```

---

### 2. Respuestas HTTP

#### `200 OK` — Consulta exitosa

```json
{
  "productos": [
    {
      "id": 10,
      "nombre": "Quinua Real Orgánica",
      "precio": 3200,
      "stock": 45,
      "cooperativa_id": 4
    },
    {
      "id": 11,
      "nombre": "Miel Pura de Queñua",
      "precio": 4500,
      "stock": 19,
      "cooperativa_id": 4
    }
  ],
  "paginacion": {
    "cooperativaId": 4,
    "pagina": 2,
    "porPagina": 20,
    "cantidad": 2
  }
}
```

#### `400 Bad Request` — Parámetros ausentes o inválidos

Se dispara antes de ejecutar cualquier consulta en base de datos cuando:
- Falta `cooperativaId`, viene vacío o no es un entero positivo (`"abc"`, `"0"`, `"-3"`, `"1.5"`).
- Se envía `pagina` con un valor menor a `1`, vacío, decimal o no numérico (`"texto"`, `"-1"`, `"0"`).

```json
{
  "error": "El parámetro cooperativaId es obligatorio y debe ser un entero positivo."
}
```

```json
{
  "error": "El parámetro pagina debe ser un entero positivo mayor o igual a 1."
}
```

---

### 3. Notas de paginación y seguridad SQL

- **Tamaño fijo de página:** Cada página devuelve un máximo fijo de **20 resultados** (`porPagina = 20`).
- **Cálculo de desplazamiento (`LIMIT` / `OFFSET`):**
  - `LIMIT = 20`
  - `OFFSET = (pagina - 1) * 20` *(ej. `pagina = 1` -> `OFFSET 0`; `pagina = 2` -> `OFFSET 20`; `pagina = 3` -> `OFFSET 40`)*.
- **Consulta parametrizada y proyección mínima:**
  El servicio `listarProductosPorCooperativa` (`api/src/services/productoService.ts`) ejecuta únicamente marcadores posicionales `$1, $2, $3` sobre `pg` (sin interpolación de strings) y proyecta solo las 5 columnas necesarias. La columna física del modelo es `precio_unitario` (ver `docs/api-pedidos.md`) y se expone como `precio` mediante alias:
  ```sql
  SELECT id, nombre, precio_unitario AS precio, stock, cooperativa_id
  FROM productos
  WHERE cooperativa_id = $1
  ORDER BY id ASC
  LIMIT $2 OFFSET $3
  ```
- **Arquitectura de capas:**
  `routes/productoRoutes.ts` -> `validators/productoValidator.ts` (`validarConsultaProductos`) -> `controllers/productoController.ts` (`listarProductosHandler`) -> `services/productoService.ts` (`listarProductosPorCooperativa`) -> `config/db.ts` (`consultar`).
