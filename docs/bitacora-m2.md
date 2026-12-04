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

### Paso 3 · Estructura del proyecto en Express
- **Prompt:**
  > Aprobado el contrato de endpoints. Con base en el modelo de datos y los endpoints definidos en los pasos anteriores, avancemos al Paso 3 de 4: **Estructura del proyecto en Express**. Diseñá la arquitectura de carpetas y archivos siguiendo separación de responsabilidades: Rutas (`routes`), Controladores (`controllers`), Servicios (`services`), Validaciones (`middlewares` o `validators`), Manejo centralizado de errores. Mostrá el árbol de directorios propuesto y explicá brevemente la responsabilidad de cada archivo y cómo fluye una petición desde la ruta hasta el servicio. Esperá mi confirmación antes de pasar al último paso.
- **Qué revisé:** Separación estricta entre transporte HTTP (`routes` + `controllers`), validación previa de esquemas (`validators` + `middlewares`), lógica de dominio y transacciones SQL (`services` + `config/db.ts`) y captura unificada en `middlewares/errores.ts`, manteniendo nombres del dominio en español y compatibilidad con `/api`.
- **Qué corregí y por qué:** Se extrajeron `controllers/` (`pedidoController.ts`, `productoController.ts`, `cooperativaController.ts`, `autenticacionController.ts`) y `validators/` (`comunValidator.ts`, `pedidoValidator.ts`) dejando las rutas puramente declarativas, y se mantuvo la re-exportación en `utils/validacion.ts` para no romper ningún test preexistente.

### Paso 4 · Validaciones y matriz de errores
- **Prompt:**
  > Aprobada la estructura en Express. Avancemos al Paso 4 de 4: **Validaciones y matriz de errores**. Tomando los endpoints del Paso 2 y la capa de validaciones del Paso 3, detallá para cada endpoint: 1. Qué reglas de validación se aplican sobre `params`, `query` y `body` (tipos de datos, campos obligatorios, formatos, reglas de negocio como existencia de la cooperativa/producto o transiciones de estado válidas). 2. Qué código de estado HTTP exacto devuelve cada fallo (ej. 400, 404, 409, 422, 500) y bajo qué condición se dispara. Presentalo en formato de tabla o lista estructurada por endpoint. Esperá mi aprobación final.
- **Qué revisé:** Separación clara entre validaciones estructurales en `validators/pedidoValidator.ts` (`400`) y validaciones de negocio/estado en `services/pedidoService.ts` (`403` anti-IDOR, `404` existencia/vigencia, `409` concurrencia de stock y transiciones inválidas de estado, `500` con `ROLLBACK` y sin exponer trazas internas).
- **Qué corregí y por qué:** Se documentó explícitamente la matriz por endpoint distinguiendo `400` (payload o formato inválido), `403` (intento de un comprador de confirmar un pedido o acceder a un pedido ajeno), `404` (cooperativa inactiva o recurso inexistente) y `409` (falta de stock bajo bloqueo `FOR UPDATE` o salto ilegal en la máquina de estados). Finalmente, tras verificar el sistema en `localhost`, se compilaron los 4 pasos aprobados en un único documento coherente en `docs/api-pedidos.md`.

## Una decisión que tomó el equipo (y no la IA)
El equipo definió el marco operativo y de seguridad del proyecto desde el inicio: exigir que **cada pedido pertenezca a una única cooperativa** (para reflejar la operatoria real de despacho y liquidación independiente de cada cooperativa andina), prohibir el uso de `any`, exigir validación local completa antes de cualquier `git commit`, mantener documentación viva ante cada cambio y no agregar ni descargar dependencias sin autorización explícita.

## Qué skill usaría más y por qué
Usaría principalmente **`nuevo-endpoint`** (`.agents/skills/nuevo-endpoint/SKILL.md`), porque traduce directamente especificaciones como `docs/api-pedidos.md` al patrón exacto del repositorio (`routes/` -> `services/` -> `db.ts` parametrizado + middlewares de rol/cooperativa + `leerCuerpoObjeto` + `node:test` + sincronización de `README.md`). En combinación con **`refactor-seguro`**, permite evolucionar servicios complejos como `pedidoService.ts` garantizando que los tests existentes sigan pasando sin cambios.

## Enlaces de entrega
- **Repositorio:** https://github.com/GonzaloG18/Feria-Andina
- **Especificación API de pedidos:** [docs/api-pedidos.md](./api-pedidos.md)
- **Bitácora M2:** [docs/bitacora-m2.md](./bitacora-m2.md)
