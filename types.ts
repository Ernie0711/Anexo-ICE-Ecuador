
export interface Product {
  id: number;
  Producto_Denominado: string;
  Grado_Alcoholico_GL: number;
  Capacidades_cc: number[];
  Notificacion_Sanitaria: string;
  Fecha_Inicial: string; // YYYY-MM-DD
  Fecha_Final: string; // YYYY-MM-DD
  Codigo_SKU_Base: string;
}

export interface Client {
  id: number;
  ruc: string;
  razonSocial: string;
}

export interface SaleRecord {
  id: string;
  productId: number;
  sku: string;
  client: Client;
  productName: string;
  capacity: number;
  quantity: number;
  pureAlcohol: number;
}