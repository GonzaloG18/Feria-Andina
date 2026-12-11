# Feria Andina · API (`/api`)

Backend REST construido con Node.js (`>=22.0.0`), Express (`^4.21.1`), **MySQL** (`mysql2 ^3.11.5`) y TypeScript estricto (`NodeNext`, `type: "module"`).

## Base de datos MySQL

- **Esquema físico MySQL 8.0+:** documentado en `sql/schema.mysql.sql` (`InnoDB`, `utf8mb4_unicode_ci`, claves foráneas y restricciones `CHECK`).
- **Driver principal:** `mysql2/promise` en `src/config/db.ts` utilizando exclusivamente consultas parametrizadas posicionales (`?`) y transacciones con `SELECT ... FOR UPDATE`.
- **Inicialización automática y desarrollo local:** `src/config/inicializarDb.ts` crea las tablas si no existen y siembra las 5 cooperativas regionales, cuentas con hash `bcrypt` real, catálogo y pedidos históricos. Si en desarrollo local aún no hay un servidor MySQL escuchando en `127.0.0.1:3306` ni `MYSQL_URL` definida, activa automáticamente el motor SQL persistente local en `api/data/` (excluido en `.gitignore`).

## Endpoints disponibles

| Método | Ruta | Protección | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/` y `/salud` | Pública | Estado operativo de la API |
| `GET` | `/autenticacion/cuentas-demo` | Pública (solo no-prod) | Metadatos públicos de perfiles rápidos de prueba |
| `POST` | `/autenticacion/registro` | Pública + Rate Limit | Registro de comprador o cooperativa (`bcrypt` costo 12) |
| `POST` | `/autenticacion/login` | Pública + Rate Limit | Autenticación y emisión de JWT HS256 |
| `POST` | `/autenticacion/login-demo` | Pública (solo no-prod) + Rate Limit | Acceso rápido verificado con `bcrypt` en servidor |
| `GET` | `/autenticacion/perfil` | JWT Bearer | Datos públicos de la sesión activa |
| `GET` | `/cooperativas` y `/cooperativas/:id` | Pública | Listado y detalle de cooperativas activas |
| `POST` | `/cooperativas` | JWT + `administrador` | Alta de cooperativa |
| `GET` | `/productos` | Pública (`?cooperativaId=<uuid>&pagina=<int>`) | Catálogo paginado (20 por página, `activo = TRUE`) |
| `GET` | `/productos/buscar` | Pública (`?q=&cooperativaId=&soloConStock=&pagina=`) | Buscador transversal de productos indicando cooperativas y stock |
| `GET` | `/productos/:id` | Pública | Detalle de producto activo |
| `POST` | `/productos` | JWT + `cooperativa`/`administrador` | Publicar nuevo producto en la cooperativa propia |
| `PATCH` | `/productos/:id` | JWT + `cooperativa`/`administrador` | Ajustar stock (`+1`, `-1`, `0`) o editar producto propio (anti-IDOR) |
| `DELETE` | `/productos/:id` | JWT + `cooperativa`/`administrador` | Baja lógica (`activo = FALSE`) preservando historial de ventas |
| `GET` | `/pedidos` | JWT Bearer | Listado paginado con alcance por rol e ítems cargados en lote (sin N+1) |
| `GET` | `/pedidos/resumen-ventas` | JWT + `cooperativa`/`administrador` | Total vendido, ventas por producto y ventas por mes (excluye cancelados) |
| `GET` | `/pedidos/:id` | JWT Bearer (anti-IDOR) | Detalle de pedido e ítems |
| `POST` | `/pedidos` | JWT + `comprador`/`administrador` + Rate Limit | Compra segura: precio verificado en servidor + bloqueo `FOR UPDATE` |
| `PATCH` | `/pedidos/:id/estado` | JWT + máquina de estados | Transición de estado y restitución de stock al cancelar |

## Seguridad en las compras

- **Firma criptográfica JWT HS256:** `firmarTokenAcceso` y `verificarTokenAcceso` (`src/utils/seguridad.ts`) con `timingSafeEqual` y expiración de 8 horas.
- **Integridad de precios y comprador:** `crearPedido` toma `compradorId` únicamente de `req.usuario.id` y obtiene `precio_unitario` desde MySQL dentro de la transacción, ignorando cualquier precio o total enviado por el cliente.
- **Prevención de sobreventa y deadlocks:** ordena los ítems por `productoId` antes de ejecutar `SELECT ... FOR UPDATE`, valida stock suficiente (`409 Conflict` con `ROLLBACK` automático si falta stock) y calcula subtotales en centavos enteros.
- **Limitación de tasa (`src/middlewares/limitadorTasa.ts`):** protege `/autenticacion/*` y `POST /pedidos` contra fuerza bruta y ráfagas automatizadas (`429 Too Many Requests`).
