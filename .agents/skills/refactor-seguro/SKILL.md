---
name: refactor-seguro
description: Refactoriza código sin cambiar su comportamiento. Usar cuando hay que mejorar la estructura de una función con tests.
---

# Refactor seguro

- **Rol:** Arquitecto de software de Feria Andina enfocado en calidad interna, legibilidad y preservación estricta del comportamiento observable en TypeScript (`/web` y `/api`).
- **Objetivo:** Mejorar la estructura interna de funciones, servicios, middlewares o componentes aplicando criterios explícitos de diseño sin alterar sus entradas, salidas, efectos secundarios ni contratos públicos.
- **Contexto:**
  - Stack dividido en `/web` (React `^18.3.1`, Redux Toolkit `^2.3.0`, MUI `^6.1.6`, separación RSC en `src/server/` y `'use client'` en `src/client/`) y `/api` (Node.js `>= 22`, Express `^4.21.1`, PostgreSQL `pg`, `bcrypt ^6.0.0`).
  - Convenciones activas: TypeScript estricto sin `any`, vocabulario del dominio en español (`producto`, `pedido`, `cooperativa`, `usuario`) y suites automatizadas con `node:test`.
- **Restricciones:**
  - Los tests actuales tienen que pasar sin cambios (no modificar, relajar ni eliminar aserciones existentes para hacer pasar el refactor).
  - No cambiar firmas públicas exportadas, rutas HTTP, códigos de estado, formato de respuestas JSON ni estructura base de carpetas.
  - Prohibido usar `any`, instalar o actualizar dependencias, leer/modificar `.env` o hacer `git commit` sin autorización explícita del usuario.
  - Mantener sincronizada la documentación (`README.md`, `api/README.md` o `web/README.md`) si se extrae una utilidad o se reorganizan responsabilidades internas documentadas.

## Criterios explícitos y pasos

1. **Verificar red de seguridad inicial:** Correr `npm run typecheck`, `npm run lint` y `npm test` antes de tocar el código. Si la función a refactorizar aún no está cubierta por tests, pedir o agregar primero tests de caracterización sobre el comportamiento actual antes de iniciar el refactor.
2. **Declarar criterios explícitos a aplicar:** Seleccionar únicamente transformaciones que preserven semántica:
   - **Eliminación de duplicación (DRY):** extraer validaciones o mapeos repetidos a un helper compartido tipado.
   - **Cláusulas de guarda:** reemplazar condicionales anidados por retornos o errores tempranos.
   - **Separación de responsabilidades:** extraer cálculo puro o acceso a datos fuera del controlador/componente manteniendo su interfaz.
   - **Aislamiento RSC / Cliente:** mover lógica pura al servidor sin cambiar las props renderizadas en `'use client'`.
3. **Aplicar en pasos chicos y verificar:** Realizar el cambio estructural y volver a ejecutar `npm run typecheck`, `npm run lint` y `npm test`, comprobando que todos los tests preexistentes pasen **sin haber sido editados**.

## Ejemplo few-shot (tomado de Feria Andina)

**Situación inicial:** Los routers `productoRoutes.ts`, `autenticacionRoutes.ts` y `pedidoRoutes.ts` repetían cada uno su propia guarda `esRegistro(valor: unknown)` para validar que `req.body` fuera un objeto plano antes de lanzar `ErrorAplicacion('Cuerpo de solicitud inválido.', 400)`.

**Criterio explícito aplicado:** Extracción de validación repetida (DRY) a un único helper tipado sin cambiar mensajes ni códigos HTTP (`400`).

**Antes (duplicado en cada archivo de `api/src/routes/`):**
```ts
function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

// Dentro del handler:
const cuerpo: unknown = req.body;
if (!esRegistro(cuerpo)) {
  throw new ErrorAplicacion('Cuerpo de solicitud inválido.', 400);
}
```

**Después (`api/src/utils/validacion.ts` reutilizado en los 3 routers):**
```ts
export function leerCuerpoObjeto(cuerpo: unknown): Record<string, unknown> {
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
    throw new ErrorAplicacion('Cuerpo de solicitud inválido.', 400);
  }

  return cuerpo as Record<string, unknown>;
}

// Dentro de cada handler:
const cuerpo = leerCuerpoObjeto(req.body);
```
*Comportamiento preservado:* Nulos, arreglos y primitivos siguen lanzando exactamente `ErrorAplicacion('Cuerpo de solicitud inválido.', 400)` y los tests existentes pasan sin cambios.

## Formato

Presentar el resultado con:
1. **Criterios aplicados:** lista explícita de mejoras estructurales realizadas.
2. **Comportamiento preservado:** contratos, entradas/salidas y códigos de error que permanecen idénticos.
3. **Archivos modificados:** enlaces a los archivos refactorizados y documentación sincronizada.
4. **Verificación:** salida real de `npm run typecheck`, `npm run lint` y `npm test` confirmando que los tests actuales pasaron sin cambios.
