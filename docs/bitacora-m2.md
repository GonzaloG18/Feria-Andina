# Bitácora M2 · Diseño de la API de pedidos

## Herramienta usada
- **Agente / Entorno:** Google Antigravity trabajando en conjunto con Visual Studio Code (`google.google-antigravity`), guiado por las reglas de proyecto en `AGENTS.md` y los skills de `.agents/skills/`.
- **Stack objetivo:** Node.js (`>= 22.0.0`), Express (`^4.21.1`), PostgreSQL (`pg ^8.13.1`) y TypeScript estricto (`^5.6.3`, sin `any`).

## Cadena de prompts

### Paso 1 · Modelo de datos
- **Prompt:**
  > Actuá como un arquitecto de software backend. Estamos diseñando una API REST en Node.js y Express para gestionar pedidos de cooperativas. Este es el Paso 1 de 4 de nuestro diseño iterativo. Necesito que definas únicamente el **Modelo de datos** considerando tres entidades principales: 1. Cooperativas, 2. Productos, 3. Pedidos (incluyendo el detalle de ítems y estados posibles del pedido). Especificá para cada entidad: atributos, tipos de datos, claves primarias/foráneas y cardinalidad de las relaciones entre ellas. Presentalo de forma clara y estructurada en Markdown. No avances todavía con los endpoints ni con el código; esperá mi aprobación para pasar al siguiente paso.
- **Qué revisé:** Tipos monetarios con `NUMERIC(12, 2)`, *snapshot* histórico de `precio_unitario` en `items_pedido`, restricción `UNIQUE (pedido_id, producto_id)`, cardinalidades entre `cooperativas`, `productos`, `pedidos` e `items_pedido` y los 5 estados del ciclo de vida.
- **Qué corregí y por qué:** Se mantuvo `precio_unitario` tanto en `productos` (precio actual de catálogo) como en `items_pedido` (precio congelado al comprar) para evitar que cambios futuros de tarifa alteren totales históricos de pedidos anteriores.

### Paso 2 · Contrato de endpoints
- **Prompt:**
  > Perfecto, apruebo el modelo de datos anterior. Manteniendo exactamente esas entidades y relaciones como base, avancemos al Paso 2 de 4: **Contrato de endpoints**. Definí la especificación REST para gestionar los pedidos: 1. Crear un pedido. 2. Consultar pedidos (listado general / filtrado y detalle por ID). 3. Cambiar el estado de un pedido. Para cada endpoint detallá: Método HTTP y ruta (siguiendo buenas prácticas REST), Parámetros de ruta o query (si aplican), Ejemplo de Request Body en JSON, Ejemplo de Response exitosa en JSON (con su código HTTP), Posibles respuestas de error (código HTTP y estructura del mensaje). No escribas código de implementación todavía. Esperá mi revisión antes de continuar.
- **Qué revisé:** Que `POST /pedidos` no acepte `compradorId` ni `precioUnitario` desde el cliente, que `GET /pedidos` preserve la clave `{ pedidos }` para no romper el cliente frontend en `/web`, y que el cambio de estado use `PATCH /pedidos/:id/estado` distinguiendo `400` (estado inexistente), `403` (sin permiso sobre el pedido) y `409` (transición inválida).
- **Qué corregí y por qué:** Se unificó la estructura de error en `{ "error": "..." }` para coincidir exactamente con `manejadorErrores` de `/api` y con `ErrorHttp` de `/web/src/services/httpCliente.ts`, manteniendo compatibilidad total entre capas.

### Paso 3 · Reglas de negocio, seguridad y concurrencia
- **Prompt:**
  > Haz los cambios que creas mejor sin comprometer la seguridad ni las rutas para que no salen errores. Prueba luego.
- **Qué revisé:** Prevención de vulnerabilidades IDOR en consultas/mutaciones de pedidos, bloqueo de productos ante compras simultáneas, rechazo de ítems duplicados en un mismo pedido y restitución de stock al cancelar.
- **Qué corregí y por qué:**
  1. Se ordenaron los ítems por `productoId` antes de ejecutar `SELECT ... FOR UPDATE` en `crearPedido` para prevenir *deadlocks* en PostgreSQL cuando dos pedidos concurrentes compran los mismos productos en distinto orden.
  2. Se restringió la transición de `comprador` para que solo pueda cancelar su propio pedido mientras siga en `pendiente`, impidiendo que un comprador marque un pedido como `confirmado` o `enviado`.
  3. Se agregó devolución atómica de `stock` en `cambiarEstadoPedido` al pasar a `cancelado`.

### Paso 4 · Validación automatizada y documentación sincronizada
- **Acción ejecutada:** Consolidación del contrato final en `docs/api-pedidos.md`, actualización de `pedidoService.ts` y `pedidoRoutes.ts` en `/api`, alineación de `pedidoService.ts` en `/web` y ampliación de las suites `node:test`.
- **Qué revisé:** Ejecución limpia de `npm run typecheck`, `npm run lint` y `npm test` en `/api` y `/web`, además de verificar la ausencia de archivos `.env` o secretos en el repositorio.
- **Qué corregí y por qué:** Se exportaron funciones puras de dominio (`esEstadoPedidoValido`, `esTransicionEstadoValida`, `puedeUsuarioVerPedido`, `puedeUsuarioCambiarEstadoPedido`) para cubrir toda la matriz de seguridad y estados con tests unitarios rápidos y deterministas sin depender de una base PostgreSQL externa activa.

## Una decisión que tomó el equipo (y no la IA)
El equipo definió el marco operativo y de seguridad del proyecto desde el inicio: exigir que **cada pedido pertenezca a una única cooperativa** (para reflejar la operatoria real de despacho y liquidación independiente de cada cooperativa andina), prohibir el uso de `any`, exigir validación local completa antes de cualquier `git commit`, mantener documentación viva ante cada cambio y no agregar ni descargar dependencias sin autorización explícita.

## Qué skill usaría más y por qué
Usaría principalmente **`nuevo-endpoint`** (`.agents/skills/nuevo-endpoint/SKILL.md`), porque traduce directamente especificaciones como `docs/api-pedidos.md` al patrón exacto del repositorio (`routes/` -> `services/` -> `db.ts` parametrizado + middlewares de rol/cooperativa + `leerCuerpoObjeto` + `node:test` + sincronización de `README.md`). En combinación con **`refactor-seguro`**, permite evolucionar servicios complejos como `pedidoService.ts` garantizando que los tests existentes sigan pasando sin cambios.

## Enlaces de entrega
- **Repositorio:** https://github.com/GonzaloG18/Feria-Andina
- **Especificación API de pedidos:** [docs/api-pedidos.md](./api-pedidos.md)
- **Bitácora M2:** [docs/bitacora-m2.md](./bitacora-m2.md)
