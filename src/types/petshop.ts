export type StaffRole = 'admin' | 'manager' | 'attendant';

export type OrderStatus =
  | 'awaiting_confirmation'
  | 'confirmed'
  | 'awaiting_payment'
  | 'preparing'
  | 'ready_for_pickup'
  | 'out_for_delivery'
  | 'completed'
  | 'cancelled';

export type PaymentMethod = 'pix' | 'credit_card' | 'debit_card' | 'cash';
export type PaymentStatus = 'pending' | 'paid';
export type DeliveryMethod = 'pickup' | 'delivery';
export type StockPolicy = 'on_confirm' | 'on_payment';

export interface DeliveryNeighborhood {
  name: string;
  fee: number;
  estimatedTime: string;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  logoUrl: string;
  bannerTitle: string;
  bannerSubtitle: string;
  bannerCta: string;
  bannerImageUrl: string;
  promoStripText: string;
  address: string;
  cityState: string;
  openingHours: string;
  pickupInstructions: string;
  phone: string;
  whatsappNumber: string;
  email: string;
  instagramUrl: string;
  facebookUrl: string;
  pixKey: string;
  pixHolderName: string;
  bankInfo: string;
  acceptedPayments: PaymentMethod[];
  deliveryNeighborhoods: DeliveryNeighborhood[];
  defaultDeliveryFee: number;
  freeShippingThreshold: number;
  minOrderValue: number;
  stockPolicy: StockPolicy;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  displayOrder: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductVariant {
  id: string;
  label: string;
  priceDelta: number;
  stock: number;
  skuSuffix?: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string;
  price: number;
  promoPrice: number | null;
  categoryId: string;
  categoryName: string;
  brandId: string;
  brandName: string;
  images: string[];
  stock: number;
  minStock: number;
  active: boolean;
  featured: boolean;
  bestSeller: boolean;
  newArrival: boolean;
  variants: ProductVariant[];
  salesCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  variantId?: string;
  variantLabel: string;
  sku: string;
  name: string;
  unitPrice: number;
  originalPrice: number;
  image?: string;
  quantity: number;
  maxStock: number;
}

export interface OrderAddress {
  cep: string;
  street: string;
  number: string;
  neighborhood: string;
  complement?: string;
  reference?: string;
}

export interface OrderItem {
  productId: string;
  sku: string;
  name: string;
  variantLabel: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OrderHistoryEntry {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  note: string;
  actorName: string;
  actorEmail: string;
  timestampIso: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  idempotencyKey: string;
  customerUid?: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  deliveryMethod: DeliveryMethod;
  address?: OrderAddress | null;
  paymentMethod: PaymentMethod;
  needsChange: boolean;
  changeFor: number;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  notes?: string;
  internalNotes?: string;
  stockDeducted: boolean;
  statusHistory: OrderHistoryEntry[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: OrderAddress | null;
  totalOrders: number;
  totalSpent: number;
  lastOrderAt?: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  variantLabel?: string;
  type: 'in' | 'out' | 'adjustment' | 'order_deduction' | 'order_reversal';
  quantity: number;
  previousStock: number;
  newStock: number;
  reason: string;
  orderId?: string | null;
  actorEmail: string;
  createdAt?: unknown;
}

export interface StaffUser {
  email: string;
  name: string;
  role: StaffRole;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorEmail: string;
  actorName: string;
  actorRole: StaffRole;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt?: unknown;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  awaiting_confirmation: 'Aguardando confirmação',
  confirmed: 'Pedido confirmado',
  awaiting_payment: 'Aguardando pagamento',
  preparing: 'Em preparação',
  ready_for_pickup: 'Pronto para retirada',
  out_for_delivery: 'Saiu para entrega',
  completed: 'Concluído',
  cancelled: 'Cancelado',
};

export const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  awaiting_confirmation: 'bg-amber-50 text-amber-800 border-amber-200',
  confirmed: 'bg-sky-50 text-sky-800 border-sky-200',
  awaiting_payment: 'bg-orange-50 text-orange-800 border-orange-200',
  preparing: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  ready_for_pickup: 'bg-teal-50 text-teal-800 border-teal-200',
  out_for_delivery: 'bg-blue-50 text-blue-800 border-blue-200',
  completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  cancelled: 'bg-rose-50 text-rose-800 border-rose-200',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: 'PIX (direto para a loja)',
  credit_card: 'Cartão de Crédito',
  debit_card: 'Cartão de Débito',
  cash: 'Dinheiro',
};

export const ROLE_LABELS: Record<StaffRole, string> = {
  admin: 'Administrador',
  manager: 'Gerente',
  attendant: 'Atendente',
};
