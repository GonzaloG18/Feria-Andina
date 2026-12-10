-- ============================================================================
-- Feria Andina · Esquema relacional MySQL 8.0+ (InnoDB · UTF-8 MB4)
-- Soporta transacciones ACID, bloqueo de filas SELECT ... FOR UPDATE y claves foráneas
-- ============================================================================

CREATE DATABASE IF NOT EXISTS feria_andina
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE feria_andina;

CREATE TABLE IF NOT EXISTS cooperativas (
  id CHAR(36) NOT NULL,
  nombre VARCHAR(150) NOT NULL,
  region VARCHAR(100) NOT NULL,
  activa BOOLEAN NOT NULL DEFAULT TRUE,
  creada_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cooperativas_nombre (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS usuarios (
  id CHAR(36) NOT NULL,
  correo VARCHAR(150) NOT NULL,
  nombre VARCHAR(150) NOT NULL,
  rol VARCHAR(30) NOT NULL,
  cooperativa_id CHAR(36) NULL,
  hash_contrasena VARCHAR(255) NOT NULL,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_usuarios_correo (correo),
  KEY idx_usuarios_cooperativa (cooperativa_id),
  CONSTRAINT fk_usuarios_cooperativa
    FOREIGN KEY (cooperativa_id) REFERENCES cooperativas (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_usuarios_rol
    CHECK (rol IN ('comprador', 'cooperativa', 'administrador'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS productos (
  id CHAR(36) NOT NULL,
  cooperativa_id CHAR(36) NOT NULL,
  nombre VARCHAR(150) NOT NULL,
  descripcion TEXT NOT NULL,
  precio_unitario DECIMAL(12, 2) NOT NULL,
  stock INT NOT NULL,
  unidad VARCHAR(40) NOT NULL,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_productos_cooperativa_activo (cooperativa_id, activo),
  CONSTRAINT fk_productos_cooperativa
    FOREIGN KEY (cooperativa_id) REFERENCES cooperativas (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_productos_precio
    CHECK (precio_unitario > 0),
  CONSTRAINT chk_productos_stock
    CHECK (stock >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pedidos (
  id CHAR(36) NOT NULL,
  comprador_id CHAR(36) NOT NULL,
  cooperativa_id CHAR(36) NOT NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'pendiente',
  total DECIMAL(12, 2) NOT NULL,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_pedidos_comprador_fecha (comprador_id, creado_en),
  KEY idx_pedidos_cooperativa_fecha (cooperativa_id, creado_en),
  CONSTRAINT fk_pedidos_comprador
    FOREIGN KEY (comprador_id) REFERENCES usuarios (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_pedidos_cooperativa
    FOREIGN KEY (cooperativa_id) REFERENCES cooperativas (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_pedidos_estado
    CHECK (estado IN ('pendiente', 'confirmado', 'enviado', 'entregado', 'cancelado')),
  CONSTRAINT chk_pedidos_total
    CHECK (total >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS items_pedido (
  id CHAR(36) NOT NULL,
  pedido_id CHAR(36) NOT NULL,
  producto_id CHAR(36) NOT NULL,
  cantidad INT NOT NULL,
  precio_unitario DECIMAL(12, 2) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_items_pedido_producto (pedido_id, producto_id),
  KEY idx_items_producto (producto_id),
  CONSTRAINT fk_items_pedido
    FOREIGN KEY (pedido_id) REFERENCES pedidos (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_items_producto
    FOREIGN KEY (producto_id) REFERENCES productos (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_items_cantidad
    CHECK (cantidad > 0),
  CONSTRAINT chk_items_precio
    CHECK (precio_unitario > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
