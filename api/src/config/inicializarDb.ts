import { randomUUID } from 'node:crypto';
import type { RolUsuario } from '../types/dominio.js';
import { hashearContrasena } from '../utils/seguridad.js';
import { consultar, ejecutarEnTransaccion } from './db.js';

export const CLAVE_DEMO_FERIA_ANDINA = 'FeriaAndina2026!';

export interface CuentaDemoPublica {
  readonly correo: string;
  readonly nombre: string;
  readonly rol: Extract<RolUsuario, 'comprador' | 'cooperativa'>;
  readonly cooperativaId: string | null;
  readonly cooperativaNombre: string | null;
  readonly region: string | null;
}

const COOPERATIVAS_SEMILLA = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    nombre: 'Manos de la Quebrada',
    region: 'Purmamarca',
    correo: 'quebrada@feria.local',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    nombre: 'Puna Alta',
    region: 'Abra Pampa',
    correo: 'puna@feria.local',
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    nombre: 'Valles Calchaquíes',
    region: 'Cafayate',
    correo: 'valles@feria.local',
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    nombre: 'Tejidos del Cardón',
    region: 'Cachi',
    correo: 'cardon@feria.local',
  },
  {
    id: '55555555-5555-4555-8555-555555555555',
    nombre: 'Sabores de Yavi',
    region: 'La Quiaca',
    correo: 'yavi@feria.local',
  },
] as const;

const COMPRADORES_SEMILLA = [
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    nombre: 'Ana Quispe',
    correo: 'ana@feria.local',
  },
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
    nombre: 'Lucas Mamani',
    correo: 'lucas@feria.local',
  },
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',
    nombre: 'Valeria Condorí',
    correo: 'valeria@feria.local',
  },
] as const;

export const CUENTAS_DEMO_PUBLICAS: readonly CuentaDemoPublica[] = [
  ...COOPERATIVAS_SEMILLA.map((coop) => ({
    correo: coop.correo,
    nombre: coop.nombre,
    rol: 'cooperativa' as const,
    cooperativaId: coop.id,
    cooperativaNombre: coop.nombre,
    region: coop.region,
  })),
  ...COMPRADORES_SEMILLA.map((comp) => ({
    correo: comp.correo,
    nombre: comp.nombre,
    rol: 'comprador' as const,
    cooperativaId: null,
    cooperativaNombre: null,
    region: null,
  })),
];

export const SENTENCIAS_DDL_ESQUEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS cooperativas (
    id CHAR(36) NOT NULL,
    nombre VARCHAR(150) NOT NULL,
    region VARCHAR(100) NOT NULL,
    activa BOOLEAN NOT NULL DEFAULT TRUE,
    creada_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE (nombre)
  )`,
  `CREATE TABLE IF NOT EXISTS usuarios (
    id CHAR(36) NOT NULL,
    correo VARCHAR(150) NOT NULL,
    nombre VARCHAR(150) NOT NULL,
    rol VARCHAR(30) NOT NULL,
    cooperativa_id CHAR(36) NULL,
    hash_contrasena VARCHAR(255) NOT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE (correo),
    FOREIGN KEY (cooperativa_id) REFERENCES cooperativas (id) ON DELETE RESTRICT
  )`,
  `CREATE TABLE IF NOT EXISTS productos (
    id CHAR(36) NOT NULL,
    cooperativa_id CHAR(36) NOT NULL,
    nombre VARCHAR(150) NOT NULL,
    descripcion TEXT NOT NULL,
    precio_unitario DECIMAL(12, 2) NOT NULL,
    stock INTEGER NOT NULL,
    unidad VARCHAR(40) NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    FOREIGN KEY (cooperativa_id) REFERENCES cooperativas (id) ON DELETE RESTRICT
  )`,
  `CREATE TABLE IF NOT EXISTS pedidos (
    id CHAR(36) NOT NULL,
    comprador_id CHAR(36) NOT NULL,
    cooperativa_id CHAR(36) NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'pendiente',
    total DECIMAL(12, 2) NOT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    FOREIGN KEY (comprador_id) REFERENCES usuarios (id) ON DELETE RESTRICT,
    FOREIGN KEY (cooperativa_id) REFERENCES cooperativas (id) ON DELETE RESTRICT
  )`,
  `CREATE TABLE IF NOT EXISTS items_pedido (
    id CHAR(36) NOT NULL,
    pedido_id CHAR(36) NOT NULL,
    producto_id CHAR(36) NOT NULL,
    cantidad INTEGER NOT NULL,
    precio_unitario DECIMAL(12, 2) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (pedido_id, producto_id),
    FOREIGN KEY (pedido_id) REFERENCES pedidos (id) ON DELETE CASCADE,
    FOREIGN KEY (producto_id) REFERENCES productos (id) ON DELETE RESTRICT
  )`,
];

interface ProductoSemilla {
  readonly id: string;
  readonly cooperativaId: string;
  readonly nombre: string;
  readonly descripcion: string;
  readonly precioUnitario: number;
  readonly stock: number;
  readonly unidad: string;
}

const PRODUCTOS_SEMILLA: readonly ProductoSemilla[] = [
  // 1. Manos de la Quebrada (Purmamarca)
  {
    id: 'b1000000-0000-4000-8000-000000000001',
    cooperativaId: '11111111-1111-4111-8111-111111111111',
    nombre: 'Quinua orgánica 1kg',
    descripcion: 'Grano lavado agroecológico cosechado en terrazas de la Quebrada.',
    precioUnitario: 2500,
    stock: 11,
    unidad: '1kg',
  },
  {
    id: 'b1000000-0000-4000-8000-000000000002',
    cooperativaId: '11111111-1111-4111-8111-111111111111',
    nombre: 'Miel de caña 500g',
    descripcion: 'Miel espesa artesanal de cocción lenta en paila.',
    precioUnitario: 1800,
    stock: 0,
    unidad: '500g',
  },
  {
    id: 'b1000000-0000-4000-8000-000000000003',
    cooperativaId: '11111111-1111-4111-8111-111111111111',
    nombre: 'Harina de algarroba 500g',
    descripcion: 'Molienda fina de vainas seleccionadas de algarrobo blanco.',
    precioUnitario: 100.33,
    stock: 4,
    unidad: '500g',
  },
  {
    id: 'b1000000-0000-4000-8000-000000000004',
    cooperativaId: '11111111-1111-4111-8111-111111111111',
    nombre: 'Dulce de cayote 450g',
    descripcion: 'Receta familiar en hebras con clavo de olor y canela.',
    precioUnitario: 2150,
    stock: 14,
    unidad: '450g',
  },
  {
    id: 'b1000000-0000-4000-8000-000000000005',
    cooperativaId: '11111111-1111-4111-8111-111111111111',
    nombre: 'Maíz morado api 1kg',
    descripcion: 'Maíz kulli de altura ideal para api morado y repostería regional.',
    precioUnitario: 1950,
    stock: 18,
    unidad: '1kg',
  },
  {
    id: 'b1000000-0000-4000-8000-000000000006',
    cooperativaId: '11111111-1111-4111-8111-111111111111',
    nombre: 'Sal rosada de Salinas Grandes 500g',
    descripcion: 'Cristales minerales extraídos artesanalmente de la cuenca puneña.',
    precioUnitario: 1400,
    stock: 25,
    unidad: '500g',
  },
  {
    id: 'b1000000-0000-4000-8000-000000000007',
    cooperativaId: '11111111-1111-4111-8111-111111111111',
    nombre: 'Ají molido de la Quebrada 200g',
    descripcion: 'Ají secado al sol natural con aroma ahumado suave.',
    precioUnitario: 1650,
    stock: 9,
    unidad: '200g',
  },
  // 2. Puna Alta (Abra Pampa)
  {
    id: 'b2000000-0000-4000-8000-000000000001',
    cooperativaId: '22222222-2222-4222-8222-222222222222',
    nombre: 'Papines andinos 2kg',
    descripcion: 'Selección multicolor de papas nativas oca, collareja y tuni.',
    precioUnitario: 3800,
    stock: 16,
    unidad: '2kg',
  },
  {
    id: 'b2000000-0000-4000-8000-000000000002',
    cooperativaId: '22222222-2222-4222-8222-222222222222',
    nombre: 'Té de muña y rica-rica 50g',
    descripcion: 'Hebras digestivas recolectadas de forma sustentable en altura.',
    precioUnitario: 1250,
    stock: 22,
    unidad: '50g',
  },
  {
    id: 'b2000000-0000-4000-8000-000000000003',
    cooperativaId: '22222222-2222-4222-8222-222222222222',
    nombre: 'Charqui de llama tradicional 250g',
    descripcion: 'Deshidratado natural en secadero solar comunitario.',
    precioUnitario: 6900,
    stock: 7,
    unidad: '250g',
  },
  // 3. Valles Calchaquíes (Cafayate)
  {
    id: 'b3000000-0000-4000-8000-000000000001',
    cooperativaId: '33333333-3333-4333-8333-333333333333',
    nombre: 'Pimentón dulce calchaquí 250g',
    descripcion: 'Pimiento rojo secado en canchones al sol de los valles.',
    precioUnitario: 2350,
    stock: 19,
    unidad: '250g',
  },
  {
    id: 'b3000000-0000-4000-8000-000000000002',
    cooperativaId: '33333333-3333-4333-8333-333333333333',
    nombre: 'Arrope de chañar 350g',
    descripcion: 'Concentrado tradicional energético elaborado a leña.',
    precioUnitario: 3400,
    stock: 8,
    unidad: '350g',
  },
  {
    id: 'b3000000-0000-4000-8000-000000000003',
    cooperativaId: '33333333-3333-4333-8333-333333333333',
    nombre: 'Nueces mariposa extra blancas 500g',
    descripcion: 'Cosecha seleccionada de fincas familiares.',
    precioUnitario: 5800,
    stock: 0,
    unidad: '500g',
  },
  // 4. Tejidos del Cardón (Cachi)
  {
    id: 'b4000000-0000-4000-8000-000000000001',
    cooperativaId: '44444444-4444-4444-8444-444444444444',
    nombre: 'Bufanda artesanal fibra de llama',
    descripcion: 'Hilado a rueca y teñido con tintes naturales de cochinilla y nogal.',
    precioUnitario: 13490,
    stock: 6,
    unidad: 'unidad',
  },
  {
    id: 'b4000000-0000-4000-8000-000000000002',
    cooperativaId: '44444444-4444-4444-8444-444444444444',
    nombre: 'Camino de mesa en telar criollo',
    descripcion: 'Guarda pampa tradicional tejida a mano.',
    precioUnitario: 18900,
    stock: 4,
    unidad: 'unidad',
  },
  // 5. Sabores de Yavi (La Quiaca)
  {
    id: 'b5000000-0000-4000-8000-000000000001',
    cooperativaId: '55555555-5555-4555-8555-555555555555',
    nombre: 'Oca deshidratada (caya) 500g',
    descripcion: 'Tubérculo andino dulce secado en heladas puneñas.',
    precioUnitario: 2950,
    stock: 13,
    unidad: '500g',
  },
  {
    id: 'b5000000-0000-4000-8000-000000000002',
    cooperativaId: '55555555-5555-4555-8555-555555555555',
    nombre: 'Yerba compuesta con poleo 500g',
    descripcion: 'Mezcla aromática con hierbas altoandinas.',
    precioUnitario: 2220,
    stock: 20,
    unidad: '500g',
  },
];

interface PedidoSemilla {
  readonly id: string;
  readonly compradorId: string;
  readonly cooperativaId: string;
  readonly estado: 'pendiente' | 'confirmado' | 'enviado' | 'entregado';
  readonly fechaIso: string;
  readonly items: readonly {
    readonly productoId: string;
    readonly cantidad: number;
    readonly precioUnitario: number;
  }[];
}

const PEDIDOS_SEMILLA: readonly PedidoSemilla[] = [
  {
    id: 'c1000000-0000-4000-8000-000000000001',
    compradorId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    cooperativaId: '11111111-1111-4111-8111-111111111111',
    estado: 'entregado',
    fechaIso: '2026-09-18 14:20:00',
    items: [
      {
        productoId: 'b1000000-0000-4000-8000-000000000001',
        cantidad: 3,
        precioUnitario: 2500,
      },
      {
        productoId: 'b1000000-0000-4000-8000-000000000004',
        cantidad: 2,
        precioUnitario: 2150,
      },
    ],
  },
  {
    id: 'c1000000-0000-4000-8000-000000000002',
    compradorId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
    cooperativaId: '11111111-1111-4111-8111-111111111111',
    estado: 'entregado',
    fechaIso: '2026-10-11 10:15:00',
    items: [
      {
        productoId: 'b1000000-0000-4000-8000-000000000005',
        cantidad: 4,
        precioUnitario: 1950,
      },
      {
        productoId: 'b1000000-0000-4000-8000-000000000006',
        cantidad: 3,
        precioUnitario: 1400,
      },
    ],
  },
  {
    id: 'c1000000-0000-4000-8000-000000000003',
    compradorId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    cooperativaId: '11111111-1111-4111-8111-111111111111',
    estado: 'entregado',
    fechaIso: '2026-11-08 16:40:00',
    items: [
      {
        productoId: 'b1000000-0000-4000-8000-000000000004',
        cantidad: 3,
        precioUnitario: 2150,
      },
      {
        productoId: 'b1000000-0000-4000-8000-000000000002',
        cantidad: 2,
        precioUnitario: 1800,
      },
    ],
  },
  {
    id: 'c1000000-0000-4000-8000-000000000004',
    compradorId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',
    cooperativaId: '11111111-1111-4111-8111-111111111111',
    estado: 'confirmado',
    fechaIso: '2026-11-24 11:05:00',
    items: [
      {
        productoId: 'b1000000-0000-4000-8000-000000000001',
        cantidad: 4,
        precioUnitario: 2500,
      },
      {
        productoId: 'b1000000-0000-4000-8000-000000000007',
        cantidad: 2,
        precioUnitario: 1650,
      },
    ],
  },
  {
    id: 'c1000000-0000-4000-8000-000000000005',
    compradorId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    cooperativaId: '11111111-1111-4111-8111-111111111111',
    estado: 'pendiente',
    fechaIso: '2026-12-03 09:30:00',
    items: [
      {
        productoId: 'b1000000-0000-4000-8000-000000000001',
        cantidad: 1,
        precioUnitario: 2500,
      },
      {
        productoId: 'b1000000-0000-4000-8000-000000000003',
        cantidad: 1,
        precioUnitario: 100.33,
      },
      {
        productoId: 'b1000000-0000-4000-8000-000000000006',
        cantidad: 1,
        precioUnitario: 1400,
      },
    ],
  },
  {
    id: 'c1000000-0000-4000-8000-000000000006',
    compradorId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    cooperativaId: '44444444-4444-4444-8444-444444444444',
    estado: 'confirmado',
    fechaIso: '2026-12-05 18:10:00',
    items: [
      {
        productoId: 'b4000000-0000-4000-8000-000000000001',
        cantidad: 1,
        precioUnitario: 13490,
      },
    ],
  },
  {
    id: 'c1000000-0000-4000-8000-000000000007',
    compradorId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    cooperativaId: '55555555-5555-4555-8555-555555555555',
    estado: 'pendiente',
    fechaIso: '2026-12-08 15:45:00',
    items: [
      {
        productoId: 'b5000000-0000-4000-8000-000000000001',
        cantidad: 2,
        precioUnitario: 2950,
      },
      {
        productoId: 'b5000000-0000-4000-8000-000000000002',
        cantidad: 2,
        precioUnitario: 2220,
      },
    ],
  },
];

let promesaInicializacion: Promise<void> | null = null;

/**
 * Crea las tablas del esquema relacional si aún no existen.
 */
export async function crearTablasEsquema(): Promise<void> {
  for (const sentencia of SENTENCIAS_DDL_ESQUEMA) {
    await consultar(sentencia);
  }
}

/**
 * Garantiza que el esquema SQL exista y, si la base está vacía, siembra cooperativas,
 * usuarios con hash bcrypt real, catálogo regional y pedidos históricos de demostración.
 */
export async function asegurarEsquemaYDatosIniciales(sembrarSiVacio = true): Promise<void> {
  if (promesaInicializacion) {
    return promesaInicializacion;
  }

  promesaInicializacion = (async () => {
    await crearTablasEsquema();

    if (!sembrarSiVacio || process.env['OMITIR_SEMILLA_INICIAL'] === '1') {
      return;
    }

    const conteo = await consultar<{ total: number | string }>(
      'SELECT COUNT(*) AS total FROM cooperativas',
    );
    const totalCooperativas = Number(conteo.rows[0]?.total ?? 0);
    if (totalCooperativas > 0) {
      return;
    }

    const hashDemo = await hashearContrasena(CLAVE_DEMO_FERIA_ANDINA);

    await ejecutarEnTransaccion(async (cliente) => {
      for (const coop of COOPERATIVAS_SEMILLA) {
        await cliente.query(
          `INSERT INTO cooperativas (id, nombre, region, activa)
           VALUES (?, ?, ?, ?)`,
          [coop.id, coop.nombre, coop.region, true],
        );

        await cliente.query(
          `INSERT INTO usuarios (id, correo, nombre, rol, cooperativa_id, hash_contrasena)
           VALUES (?, ?, ?, 'cooperativa', ?, ?)`,
          [randomUUID(), coop.correo, coop.nombre, coop.id, hashDemo],
        );
      }

      for (const comprador of COMPRADORES_SEMILLA) {
        await cliente.query(
          `INSERT INTO usuarios (id, correo, nombre, rol, cooperativa_id, hash_contrasena)
           VALUES (?, ?, ?, 'comprador', NULL, ?)`,
          [comprador.id, comprador.correo, comprador.nombre, hashDemo],
        );
      }

      for (const prod of PRODUCTOS_SEMILLA) {
        await cliente.query(
          `INSERT INTO productos (id, cooperativa_id, nombre, descripcion, precio_unitario, stock, unidad, activo)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            prod.id,
            prod.cooperativaId,
            prod.nombre,
            prod.descripcion,
            prod.precioUnitario,
            prod.stock,
            prod.unidad,
            true,
          ],
        );
      }

      for (const ped of PEDIDOS_SEMILLA) {
        const totalCentavos = ped.items.reduce(
          (acum, item) => acum + Math.round(item.precioUnitario * 100) * item.cantidad,
          0,
        );
        const totalPedido = totalCentavos / 100;

        await cliente.query(
          `INSERT INTO pedidos (id, comprador_id, cooperativa_id, estado, total, creado_en, actualizado_en)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            ped.id,
            ped.compradorId,
            ped.cooperativaId,
            ped.estado,
            totalPedido,
            ped.fechaIso,
            ped.fechaIso,
          ],
        );

        for (const item of ped.items) {
          await cliente.query(
            `INSERT INTO items_pedido (id, pedido_id, producto_id, cantidad, precio_unitario)
             VALUES (?, ?, ?, ?, ?)`,
            [randomUUID(), ped.id, item.productoId, item.cantidad, item.precioUnitario],
          );
        }
      }
    });
  })();

  try {
    await promesaInicializacion;
  } finally {
    promesaInicializacion = null;
  }
}
