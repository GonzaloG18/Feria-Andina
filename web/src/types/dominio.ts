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

/**
 * Representación de producto devuelta por `GET /productos?cooperativaId=X&pagina=Y`.
 */
export interface ProductoCatalogo {
  readonly id: number | string;
  readonly nombre: string;
  readonly precio: number;
  readonly stock: number;
  readonly cooperativa_id: number;
}

export interface PaginacionCatalogo {
  readonly cooperativaId: number;
  readonly pagina: number;
  readonly porPagina: number;
  readonly cantidad: number;
}

export interface RespuestaCatalogoPaginado {
  readonly productos: readonly ProductoCatalogo[];
  readonly paginacion: PaginacionCatalogo;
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
