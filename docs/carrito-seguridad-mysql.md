# Arquitectura · Base de Datos MySQL, Carrito de Compras y Seguridad Transaccional

Documento técnico de las funcionalidades incorporadas en la rama `feat/mysql` de **Feria Andina**.

---

## 1. Capa de Datos MySQL (`/api`)

- **Esquema físico (`api/sql/schema.mysql.sql`):**
  - Motor `InnoDB` con codificación `utf8mb4_unicode_ci`.
  - Tablas relacionales con integridad referencial: `cooperativas`, `usuarios`, `productos`, `pedidos` e `items_pedido`.
  - Montos monetarios en `DECIMAL(12, 2)` y restricciones `CHECK` sobre precios (`> 0`), stock (`>= 0`) y estados válidos.
- **Conexión y consultas seguras (`api/src/config/db.ts`):**
  - Pool de conexiones `mysql2/promise` con `decimalNumbers: true`, `timezone: 'Z'` y modo `ANSI_QUOTES`.
  - Todas las consultas de `api/src/services/` utilizan exclusivamente marcadores posicionales `?` y proyecciones explícitas de columnas (cero uso de `SELECT *`).
  - **Respaldo local transparente:** si en desarrollo local no se detecta un servidor MySQL en `127.0.0.1:3306` ni `MYSQL_URL`, el adaptador ejecuta las mismas sentencias parametrizadas `?` sobre almacenamiento SQL persistente en `api/data/` (excluido en `.gitignore`).
- **Semilla inicial (`api/src/config/inicializarDb.ts`):**
  - Crea automáticamente el esquema si no existe y siembra 5 cooperativas regionales, 8 usuarios con contraseñas hasheadas con `bcrypt` (factor de costo 12), catálogo regional y pedidos históricos de septiembre a diciembre.

---

## 2. Seguridad en las Compras

1. **Autenticación criptográfica (`api/src/utils/seguridad.ts`):**
   - Contraseñas protegidas con `bcrypt` (12 rondas, mínimo 10 caracteres).
   - Tokens JWT firmados con `HMAC-SHA256` (`HS256`), verificados con `timingSafeEqual` en tiempo constante y expiración (`exp`) de 8 horas.
2. **Integridad del pedido (`api/src/services/pedidoService.ts`):**
   - El identificador `compradorId` se toma únicamente de `req.usuario.id` (token verificado), impidiendo suplantación de comprador.
   - Los precios unitarios se leen de `productos.precio_unitario` dentro de la transacción SQL; cualquier `precio` o `total` enviado desde el cliente es descartado.
   - Los cálculos de subtotales y total se realizan en **centavos enteros** (`Math.round(monto * 100)`) para evitar errores de punto flotante IEEE-754.
3. **Bloqueo transaccional y prevención de deadlocks:**
   - Los ítems del carrito se ordenan determinísticamente por `productoId` antes de ejecutar `SELECT ... FOR UPDATE`.
   - Si algún ítem supera el stock disponible, la transacción lanza `409 Conflict` y ejecuta `ROLLBACK`, garantizando que no queden descuentos parciales de stock.
4. **Control anti-IDOR y limitación de tasa:**
   - Lectura/transición de pedidos y edición/eliminación de productos validan pertenencia estricta al comprador o a la `cooperativaId` autenticada (`403 Forbidden`).
   - `api/src/middlewares/limitadorTasa.ts` limita ráfagas sobre `/autenticacion/*` y `POST /pedidos` (`429 Too Many Requests`).

---

## 3. Carrito de Compras e Interfaz Andino Terracota y Pizarra (`/web`)

- **`carritoSlice.ts` (`web/src/store/slices/carritoSlice.ts`):**
  - Acciones `agregarProductoAlCarrito`, `incrementarCantidadCarrito` (`+` con tope en `stockDisponible`), `disminuirCantidadCarrito` (`−` con retiro automático al llegar a `0`), `quitarProductoDelCarrito`, `sincronizarCatalogoConCarrito` y `vaciarCarrito`.
  - Thunk `confirmarCompraCarrito` conectado a `POST /pedidos` con token Bearer JWT.
- **Vistas de usuario (`web/src/client/`):**
  - **Acceso (`PantallaAcceso.tsx`):** diseño dividido Pizarra + Terracota con acceso rápido a cuentas regionales de prueba y formulario manual de login/registro.
  - **Tienda (`Catalogo.tsx` + `TarjetaProducto.tsx` + `CarritoCompras.tsx`):** selector de cooperativa, tarjetas con estado `Sin stock` / `No disponible` cuando `stock === 0`, controles `+` y `−` y reflejo instantáneo del precio en pesos argentinos (`$`).
  - **Mis pedidos (`VistaMisPedidos.tsx`):** tarjetas con estado, resumen de ítems y botón de cancelación (con restitución de stock) para pedidos pendientes.
  - **Panel de Cooperativa (`PanelCooperativa.tsx`):** ABM de productos (`Publicar`, `-1 stock`, `+1 stock`, `Sin stock`, `Eliminar`), gestión de pedidos recibidos y panel de ventas por producto y por mes.
