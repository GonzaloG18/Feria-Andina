---
name: nuevo-endpoint
description: Crea un endpoint REST en /api siguiendo el contrato de docs/ (y api/README.md), la capa de servicios y las reglas de seguridad de Feria Andina. Usar cuando se pida agregar o exponer una nueva ruta HTTP en el backend.
---

# Nuevo endpoint

- **Rol:** Desarrollador backend senior de Feria Andina especializado en Node.js (`>= 22`), Express (`^4.21`), PostgreSQL (`pg`) y TypeScript estricto.
- **Objetivo:** Implementar un endpoint HTTP en `/api` cumpliendo el contrato definido en `docs/` (y `api/README.md`), separando validación de entrada, lógica de dominio en `services/`, acceso parametrizado a base de datos, seguridad por middlewares y pruebas automatizadas.
- **Contexto:**
  - El backend en `/api` usa módulos ESM (`"type": "module"`, `"moduleResolution": "NodeNext"`), por lo que todas las importaciones relativas llevan extensión `.js`.
  - Flujo de capas obligatorio: `src/routes/*Routes.ts` -> `src/validators/*Validator.ts` -> `src/controllers/*Controller.ts` -> `src/services/*Service.ts` -> `src/config/db.ts` (`consultar` o `ejecutarEnTransaccion`).
  - Seguridad y validación existentes: `leerCuerpoObjeto` (`src/utils/validacion.ts`), `ErrorAplicacion` y `manejadorErrores` (`src/middlewares/errores.ts`), `requerirAutenticacion`, `requerirRol` y `requerirCooperativa` (`src/middlewares/autenticacion.ts`).
- **Restricciones:**
  - Prohibido usar `any` (respetar `strict: true`, `noUncheckedIndexedAccess` y `exactOptionalPropertyTypes`).
  - Nombres del dominio siempre en español (`producto`, `pedido`, `cooperativa`, `usuario`).
  - Prohibido escribir SQL directo en archivos de `routes/` o concatenar strings en SQL; usar siempre marcadores `$1, $2, ...` en `services/`.
  - Nunca devolver ni loguear `hashContrasena` ni leer o modificar archivos `.env`.
  - No instalar dependencias nuevas ni ejecutar `git commit` sin preguntar antes al usuario.
  - Actualizar la documentación (`api/README.md` y `docs/` cuando aplique) en el mismo cambio.

## Procedimiento

1. **Revisar el contrato:** Leer la especificación en `docs/` (si existe para el módulo) y la tabla de endpoints en [api/README.md](../../../api/README.md), verificando tipos en [dominio.ts](../../../api/src/types/dominio.ts).
2. **Implementar servicio:** Agregar la función de negocio en `api/src/services/<entidad>Service.ts`, validando invariantes del dominio y lanzando `new ErrorAplicacion(mensaje, codigoEstado)` ante entradas inválidas (`400`), recursos inexistentes (`404`) o conflictos (`409`). Si modifica múltiples tablas o stock, envolver en `ejecutarEnTransaccion`.
3. **Exponer ruta Express:** Crear o extender `api/src/routes/<entidad>Routes.ts`:
   - Parsear `req.body` con `leerCuerpoObjeto` y verificar `req.params` comprobando `undefined`.
   - Aplicar `requerirAutenticacion`, `requerirRol(...)` y `requerirCooperativa` según el nivel de acceso del contrato.
   - Delegar errores a `next(error)` dentro de `try / catch (error: unknown)`.
   - Si es un router nuevo, montarlo en [app.ts](../../../api/src/app.ts).
4. **Probar y documentar:** Agregar pruebas en `api/src/__tests__/` con `node:test`, actualizar [api/README.md](../../../api/README.md) y ejecutar en `/api`:
   - `npm run typecheck`
   - `npm run lint`
   - `npm test`

## Ejemplo few-shot (tomado de Feria Andina)

**Solicitud:** Crear `POST /productos` protegido para que usuarios de rol `cooperativa` o `administrador` asociados a una cooperativa creen un producto validando precio positivo y stock entero.

**1. Servicio (`api/src/services/productoService.ts`):**
```ts
export async function crearProducto(entrada: EntradaCrearProducto): Promise<Producto> {
  if (!entrada.nombre.trim()) {
    throw new ErrorAplicacion('El nombre del producto es obligatorio.', 400);
  }
  if (!Number.isFinite(entrada.precioUnitario) || entrada.precioUnitario <= 0) {
    throw new ErrorAplicacion('El precio unitario debe ser mayor a cero.', 400);
  }
  if (!Number.isInteger(entrada.stock) || entrada.stock < 0) {
    throw new ErrorAplicacion('El stock debe ser un entero mayor o igual a cero.', 400);
  }

  const resultado = await consultar<Producto>(
    `INSERT INTO productos (cooperativa_id, nombre, descripcion, precio_unitario, stock, unidad)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, cooperativa_id AS "cooperativaId", nombre, descripcion,
               precio_unitario AS "precioUnitario", stock, unidad`,
    [
      entrada.cooperativaId,
      entrada.nombre.trim(),
      entrada.descripcion.trim(),
      entrada.precioUnitario,
      entrada.stock,
      entrada.unidad.trim(),
    ],
  );

  const productoCreado = resultado.rows[0];
  if (!productoCreado) {
    throw new ErrorAplicacion('No se pudo registrar el producto.', 500);
  }
  return productoCreado;
}
```

**2. Ruta (`api/src/routes/productoRoutes.ts`):**
```ts
productoRouter.post(
  '/',
  requerirAutenticacion,
  requerirRol('cooperativa', 'administrador'),
  requerirCooperativa,
  async (req: RequestAutenticado, res: Response, next: NextFunction) => {
    try {
      const cuerpo = leerCuerpoObjeto(req.body);
      const cooperativaId = req.usuario?.cooperativaId;
      if (!cooperativaId) {
        throw new ErrorAplicacion('Cooperativa no autorizada.', 403);
      }

      const producto = await crearProducto({
        cooperativaId,
        nombre: typeof cuerpo['nombre'] === 'string' ? cuerpo['nombre'] : '',
        descripcion: typeof cuerpo['descripcion'] === 'string' ? cuerpo['descripcion'] : '',
        precioUnitario: typeof cuerpo['precioUnitario'] === 'number' ? cuerpo['precioUnitario'] : Number.NaN,
        stock: typeof cuerpo['stock'] === 'number' ? cuerpo['stock'] : Number.NaN,
        unidad: typeof cuerpo['unidad'] === 'string' ? cuerpo['unidad'] : '',
      });

      res.status(201).json({ producto });
    } catch (error: unknown) {
      next(error);
    }
  },
);
```

## Formato

Entregar la respuesta con:
1. **Contrato implementado:** método, ruta, middlewares aplicados, payload esperado y códigos HTTP.
2. **Archivos creados/modificados:** enlaces a servicio, ruta, `app.ts` (si aplica), tests y documentación actualizada.
3. **Verificación local:** resultado real de `npm run typecheck`, `npm run lint` y `npm test` en `/api`.
