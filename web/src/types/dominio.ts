export type RolUsuario = 'comprador' | 'cooperativa' | 'administrador';

export type EstadoPedido = 'pendiente' | 'confirmado' | 'enviado' | 'entregado' | 'cancelado';

export interface Cooperativa {
  readonly id: string;
  readonly nombre: string;
  readonly region: string;
  readonly activa: boolean;
}

export interface UsuarioPublico {
  readonly id: string;
  readonly correo: string;
  readonly nombre: string;
  readonly rol: RolUsuario;
  readonly cooperativaId: string | null;
}

export interface CuentaDemoPublica {
  readonly correo: string;
  readonly nombre: string;
  readonly rol: Extract<RolUsuario, 'comprador' | 'cooperativa'>;
  readonly cooperativaId: string | null;
  readonly cooperativaNombre: string | null;
  readonly region: string | null;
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
 * Representación de producto devuelta por `GET /productos?cooperativaId=<uuid>&pagina=<n>`.
 */
export interface ProductoCatalogo {
  readonly id: string;
  readonly nombre: string;
  readonly precio: number;
  readonly stock: number;
  readonly cooperativaId: string;
}

export interface PaginacionCatalogo {
  readonly cooperativaId: string;
  readonly pagina: number;
  readonly porPagina: number;
  readonly cantidad: number;
  readonly haySiguiente: boolean;
}

export interface RespuestaCatalogoPaginado {
  readonly productos: readonly ProductoCatalogo[];
  readonly paginacion: PaginacionCatalogo;
}

export interface ProductoBusquedaCooperativa extends ProductoCatalogo {
  readonly descripcion: string;
  readonly unidad: string;
  readonly cooperativaNombre: string;
  readonly cooperativaRegion: string;
  readonly enStock: boolean;
}

export interface ResumenCooperativaBusqueda {
  readonly cooperativaId: string;
  readonly cooperativaNombre: string;
  readonly cooperativaRegion: string;
  readonly totalCoincidencias: number;
  readonly disponiblesEnStock: number;
}

export interface RespuestaBusquedaProductos {
  readonly productos: readonly ProductoBusquedaCooperativa[];
  readonly cooperativasConProducto: readonly ResumenCooperativaBusqueda[];
  readonly paginacion: {
    readonly pagina: number;
    readonly porPagina: number;
    readonly cantidad: number;
    readonly haySiguiente: boolean;
  };
}

export interface ItemCarrito {
  readonly productoId: string;
  readonly nombre: string;
  readonly precioUnitario: number;
  readonly cantidad: number;
  readonly stockDisponible: number;
}

export interface ItemPedido {
  readonly id?: string;
  readonly productoId: string;
  readonly nombreProducto?: string;
  readonly unidad?: string;
  readonly cantidad: number;
  readonly precioUnitario: number;
  readonly subtotal?: number;
}

export interface Pedido {
  readonly id: string;
  readonly compradorId: string;
  readonly cooperativaId: string;
  readonly nombreComprador?: string;
  readonly nombreCooperativa?: string;
  readonly estado: EstadoPedido;
  readonly items: readonly ItemPedido[];
  readonly total: number;
  readonly creadoEn: string;
}

export interface VentaPorProducto {
  readonly productoId: string;
  readonly nombre: string;
  readonly unidades: number;
  readonly total: number;
}

export interface VentaPorMes {
  readonly mes: string;
  readonly pedidos: number;
  readonly total: number;
}

export interface ResumenVentasCooperativa {
  readonly cooperativa: {
    readonly id: string;
    readonly nombre: string;
    readonly region: string;
  };
  readonly totalVendidoAcumulado: number;
  readonly pedidosContabilizados: number;
  readonly ventasPorProducto: readonly VentaPorProducto[];
  readonly ventasPorMes: readonly VentaPorMes[];
}
