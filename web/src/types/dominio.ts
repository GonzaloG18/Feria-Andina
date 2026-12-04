export type RolUsuario = 'comprador' | 'cooperativa' | 'administrador';

export type EstadoPedido = 'pendiente' | 'confirmado' | 'enviado' | 'entregado' | 'cancelado';

export interface Cooperativa {
  readonly id: string;
  readonly nombre: string;
  readonly region: string;
  readonly activa: boolean;
}

export interface Producto {
  readonly id: string;
  readonly cooperativaId: string;
  readonly nombre: string;
  readonly descripcion: string;
  readonly precioUnitario: number;
  readonly stock: number;
  readonly unidad: string;
}

export interface ItemPedido {
  readonly productoId: string;
  readonly cantidad: number;
  readonly precioUnitario: number;
}

export interface Pedido {
  readonly id: string;
  readonly compradorId: string;
  readonly cooperativaId: string;
  readonly estado: EstadoPedido;
  readonly items: readonly ItemPedido[];
  readonly total: number;
  readonly creadoEn: string;
}
