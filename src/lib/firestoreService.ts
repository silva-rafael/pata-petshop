import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_BRANDS,
  DEFAULT_CATEGORIES,
  DEFAULT_PRODUCTS,
  DEFAULT_STORE_SETTINGS,
} from './seedData';
import {
  AuditLog,
  Brand,
  Category,
  Customer,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  StaffRole,
  StaffUser,
  StockMovement,
  StockPolicy,
  StoreSettings,
} from '../types/petshop';
import { toDate } from './formatters';

function clampString(value: unknown, max: number): string {
  return String(value ?? '').trim().slice(0, max);
}

// ============================================================================
// 1. CONFIGURAÇÕES DA LOJA (/settings/store)
// ============================================================================

export function sanitizeStoreSettingsPayload(settings: StoreSettings) {
  return {
    storeName: clampString(settings.storeName, 100) || 'Pata Nobre Petshop',
    tagline: clampString(settings.tagline, 180),
    logoUrl: clampString(settings.logoUrl, 500),
    bannerTitle: clampString(settings.bannerTitle, 140),
    bannerSubtitle: clampString(settings.bannerSubtitle, 320),
    bannerCta: clampString(settings.bannerCta, 60),
    bannerImageUrl: clampString(settings.bannerImageUrl, 500),
    promoStripText: clampString(settings.promoStripText, 180),
    address: clampString(settings.address, 250) || 'Endereço não informado',
    cityState: clampString(settings.cityState, 120),
    openingHours: clampString(settings.openingHours, 160) || 'Seg a Sáb: 08h30 às 19h30',
    pickupInstructions: clampString(settings.pickupInstructions, 400),
    phone: clampString(settings.phone, 30),
    whatsappNumber: clampString(settings.whatsappNumber, 30) || '5511999998888',
    email: clampString(settings.email, 120),
    instagramUrl: clampString(settings.instagramUrl, 250),
    facebookUrl: clampString(settings.facebookUrl, 250),
    pixKey: clampString(settings.pixKey, 160),
    pixHolderName: clampString(settings.pixHolderName, 120),
    bankInfo: clampString(settings.bankInfo, 300),
    acceptedPayments: (settings.acceptedPayments || ['pix']).slice(0, 4),
    deliveryNeighborhoods: (settings.deliveryNeighborhoods || [])
      .filter((n) => n && n.name.trim())
      .slice(0, 40)
      .map((n) => ({
        name: clampString(n.name, 80),
        fee: Math.max(0, Number(n.fee || 0)),
        estimatedTime: clampString(n.estimatedTime || '45 min', 40),
      })),
    defaultDeliveryFee: Math.max(0, Number(settings.defaultDeliveryFee || 0)),
    freeShippingThreshold: Math.max(0, Number(settings.freeShippingThreshold || 0)),
    minOrderValue: Math.max(0, Number(settings.minOrderValue || 0)),
    stockPolicy: settings.stockPolicy === 'on_payment' ? 'on_payment' : 'on_confirm',
    updatedAt: serverTimestamp(),
  };
}

export async function fetchStoreSettingsOnce(): Promise<StoreSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'));
    return snap.exists() ? (snap.data() as StoreSettings) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/store');
  }
}

export function subscribeStoreSettings(
  onData: (settings: StoreSettings | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'settings', 'store'),
    (snap) => {
      onData(snap.exists() ? (snap.data() as StoreSettings) : null);
    },
    (error) => {
      if (onError) onError(error);
      else console.error('Erro ao observar settings/store:', error);
    }
  );
}

export async function saveStoreSettings(settings: StoreSettings): Promise<void> {
  try {
    const payload = sanitizeStoreSettingsPayload(settings);
    await setDoc(doc(db, 'settings', 'store'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/store');
  }
}

// ============================================================================
// 2. CATEGORIAS E MARCAS (/categories, /brands)
// ============================================================================

export function subscribeCategories(onData: (items: Category[]) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'categories'), orderBy('displayOrder', 'asc')),
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'categories')
  );
}

export async function saveCategory(
  categoryId: string,
  data: Omit<Category, 'id'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'categories', categoryId), {
      name: clampString(data.name, 80),
      slug: clampString(data.slug, 80),
      description: clampString(data.description, 240),
      displayOrder: Math.max(0, Number(data.displayOrder || 0)),
      active: Boolean(data.active),
      createdAt: data.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `categories/${categoryId}`);
  }
}

export function subscribeBrands(onData: (items: Brand[]) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'brands'), orderBy('name', 'asc')),
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Brand, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'brands')
  );
}

export async function saveBrand(brandId: string, data: Omit<Brand, 'id'>): Promise<void> {
  try {
    await setDoc(doc(db, 'brands', brandId), {
      name: clampString(data.name, 80),
      slug: clampString(data.slug, 80),
      active: Boolean(data.active),
      createdAt: data.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `brands/${brandId}`);
  }
}

// ============================================================================
// 3. PRODUTOS (/products)
// ============================================================================

export function subscribeProducts(onData: (items: Product[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'products'),
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'products')
  );
}

export async function fetchProductById(productId: string): Promise<Product | null> {
  try {
    const snap = await getDoc(doc(db, 'products', productId));
    return snap.exists() ? ({ id: snap.id, ...(snap.data() as Omit<Product, 'id'>) } as Product) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `products/${productId}`);
  }
}

export async function saveProduct(productId: string, data: Omit<Product, 'id'>): Promise<void> {
  try {
    const price = Math.round(Math.max(0.01, Number(data.price)) * 100) / 100;
    const promo =
      typeof data.promoPrice === 'number' && data.promoPrice > 0 && data.promoPrice < price
        ? Math.round(data.promoPrice * 100) / 100
        : null;

    await setDoc(doc(db, 'products', productId), {
      sku: clampString(data.sku, 50),
      name: clampString(data.name, 140),
      description: clampString(data.description, 2000) || clampString(data.name, 140),
      price,
      promoPrice: promo,
      categoryId: clampString(data.categoryId, 128),
      categoryName: clampString(data.categoryName, 80),
      brandId: clampString(data.brandId, 128),
      brandName: clampString(data.brandName, 80),
      images: (data.images || []).map((u) => clampString(u, 500)).filter(Boolean).slice(0, 8),
      stock: Math.max(0, Math.floor(Number(data.stock || 0))),
      minStock: Math.max(0, Math.floor(Number(data.minStock || 0))),
      active: Boolean(data.active),
      featured: Boolean(data.featured),
      bestSeller: Boolean(data.bestSeller),
      newArrival: Boolean(data.newArrival),
      variants: (data.variants || []).slice(0, 12).map((v) => ({
        id: clampString(v.id || `var_${Date.now()}`, 64),
        label: clampString(v.label || 'Padrão', 80),
        priceDelta: Number(v.priceDelta || 0),
        stock: Math.max(0, Math.floor(Number(v.stock || 0))),
        skuSuffix: clampString(v.skuSuffix || '', 24),
      })),
      salesCount: Math.max(0, Math.floor(Number(data.salesCount || 0))),
      createdAt: data.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${productId}`);
  }
}

export async function deleteProductById(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
  }
}

// ============================================================================
// 4. PEDIDOS (/orders)
// ============================================================================

export async function createGuestOrder(
  orderId: string,
  payload: Omit<Order, 'id' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'orders', orderId), {
      orderNumber: clampString(payload.orderNumber, 20),
      idempotencyKey: clampString(payload.idempotencyKey, 128),
      customerUid: payload.customerUid ?? null,
      customerName: clampString(payload.customerName, 120),
      customerPhone: clampString(payload.customerPhone, 30),
      customerEmail: clampString(payload.customerEmail || '', 120),
      deliveryMethod: payload.deliveryMethod,
      address: payload.address ?? null,
      paymentMethod: payload.paymentMethod,
      needsChange: Boolean(payload.needsChange),
      changeFor: Math.max(0, Number(payload.changeFor || 0)),
      paymentStatus: 'pending',
      status: 'awaiting_confirmation',
      items: (payload.items || []).slice(0, 50),
      subtotal: Math.max(0.01, Number(payload.subtotal)),
      deliveryFee: Math.max(0, Number(payload.deliveryFee || 0)),
      total: Math.max(0.01, Number(payload.total)),
      notes: clampString(payload.notes || '', 600),
      internalNotes: '',
      stockDeducted: false,
      statusHistory: (payload.statusHistory || []).slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
  }
}

export function subscribeOrders(onData: (items: Order[]) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'orders'), orderBy('createdAt', 'desc')),
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'orders')
  );
}

const STOCK_DEDUCTION_STATUSES: OrderStatus[] = [
  'confirmed',
  'preparing',
  'ready_for_pickup',
  'out_for_delivery',
  'completed',
];

export async function updateOrderWithStockTransaction(params: {
  orderId: string;
  nextStatus: OrderStatus;
  nextPaymentStatus: PaymentStatus;
  internalNotes: string;
  noteText: string;
  actorName: string;
  actorEmail: string;
  stockPolicy: StockPolicy;
}): Promise<void> {
  const {
    orderId,
    nextStatus,
    nextPaymentStatus,
    internalNotes,
    noteText,
    actorName,
    actorEmail,
    stockPolicy,
  } = params;
  const nowIso = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const orderRef = doc(db, 'orders', orderId);
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) throw new Error('Pedido não encontrado.');
      const currentOrder = orderSnap.data() as Order;

      const shouldDeduct =
        !currentOrder.stockDeducted &&
        nextStatus !== 'cancelled' &&
        (stockPolicy === 'on_confirm'
          ? STOCK_DEDUCTION_STATUSES.includes(nextStatus)
          : nextPaymentStatus === 'paid');

      const shouldReverse = Boolean(currentOrder.stockDeducted) && nextStatus === 'cancelled';

      const productDocs = new Map<string, Record<string, any>>();
      if (shouldDeduct || shouldReverse) {
        for (const item of currentOrder.items) {
          if (!productDocs.has(item.productId)) {
            const pRef = doc(db, 'products', item.productId);
            const pSnap = await tx.get(pRef);
            if (pSnap.exists()) {
              productDocs.set(item.productId, pSnap.data());
            }
          }
        }
      }

      let nextStockDeducted = Boolean(currentOrder.stockDeducted);

      if (shouldDeduct) {
        for (const item of currentOrder.items) {
          const pData = productDocs.get(item.productId);
          if (!pData) continue;
          const prevStock = Number(pData.stock || 0);
          const newStock = Math.max(0, prevStock - item.quantity);
          const updatedVariants = Array.isArray(pData.variants)
            ? pData.variants.map((v: any) =>
                v.label === item.variantLabel
                  ? { ...v, stock: Math.max(0, Number(v.stock || 0) - item.quantity) }
                  : v
              )
            : [];

          pData.stock = newStock;
          pData.variants = updatedVariants;
          pData.salesCount = Number(pData.salesCount || 0) + item.quantity;

          tx.update(doc(db, 'products', item.productId), {
            stock: newStock,
            variants: updatedVariants,
            salesCount: pData.salesCount,
            updatedAt: serverTimestamp(),
          });

          const movId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          tx.set(doc(db, 'stock_movements', movId), {
            productId: item.productId,
            productName: clampString(item.name, 140),
            sku: clampString(item.sku, 50),
            variantLabel: clampString(item.variantLabel, 80),
            type: 'order_deduction',
            quantity: item.quantity,
            previousStock: prevStock,
            newStock,
            reason: clampString(`Baixa automática — Pedido Nº ${currentOrder.orderNumber}`, 250),
            orderId,
            actorEmail,
            createdAt: serverTimestamp(),
          });
        }
        nextStockDeducted = true;
      } else if (shouldReverse) {
        for (const item of currentOrder.items) {
          const pData = productDocs.get(item.productId);
          if (!pData) continue;
          const prevStock = Number(pData.stock || 0);
          const newStock = prevStock + item.quantity;
          const updatedVariants = Array.isArray(pData.variants)
            ? pData.variants.map((v: any) =>
                v.label === item.variantLabel
                  ? { ...v, stock: Number(v.stock || 0) + item.quantity }
                  : v
              )
            : [];

          pData.stock = newStock;
          pData.variants = updatedVariants;

          tx.update(doc(db, 'products', item.productId), {
            stock: newStock,
            variants: updatedVariants,
            salesCount: Math.max(0, Number(pData.salesCount || 0) - item.quantity),
            updatedAt: serverTimestamp(),
          });

          const movId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          tx.set(doc(db, 'stock_movements', movId), {
            productId: item.productId,
            productName: clampString(item.name, 140),
            sku: clampString(item.sku, 50),
            variantLabel: clampString(item.variantLabel, 80),
            type: 'order_reversal',
            quantity: item.quantity,
            previousStock: prevStock,
            newStock,
            reason: clampString(
              `Estorno por cancelamento — Pedido Nº ${currentOrder.orderNumber}`,
              250
            ),
            orderId,
            actorEmail,
            createdAt: serverTimestamp(),
          });
        }
        nextStockDeducted = false;
      }

      const nextHistory = [
        ...(currentOrder.statusHistory || []),
        {
          status: nextStatus,
          paymentStatus: nextPaymentStatus,
          note: noteText,
          actorName,
          actorEmail,
          timestampIso: nowIso,
        },
      ].slice(-40);

      tx.update(orderRef, {
        status: nextStatus,
        paymentStatus: nextPaymentStatus,
        internalNotes: clampString(internalNotes, 600),
        stockDeducted: nextStockDeducted,
        statusHistory: nextHistory,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

// ============================================================================
// 5. ESTOQUE E MOVIMENTAÇÕES (/stock_movements)
// ============================================================================

export function subscribeStockMovements(onData: (items: StockMovement[]) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'stock_movements'), orderBy('createdAt', 'desc')),
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StockMovement, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'stock_movements')
  );
}

export async function recordStockMovement(params: {
  productId: string;
  productName: string;
  sku: string;
  movType: 'in' | 'out' | 'adjustment';
  quantity: number;
  reason: string;
  actorEmail: string;
}): Promise<void> {
  const { productId, productName, sku, movType, quantity, reason, actorEmail } = params;
  try {
    await runTransaction(db, async (tx) => {
      const pRef = doc(db, 'products', productId);
      const pSnap = await tx.get(pRef);
      if (!pSnap.exists()) {
        throw new Error('Salve o catálogo inicial no Firestore antes de ajustar estoque.');
      }
      const current = pSnap.data();
      const prevStock = Number(current.stock || 0);
      const nextStock =
        movType === 'in'
          ? prevStock + quantity
          : movType === 'out'
          ? Math.max(0, prevStock - quantity)
          : Math.max(0, quantity);

      tx.update(pRef, {
        stock: nextStock,
        updatedAt: serverTimestamp(),
      });

      const movId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      tx.set(doc(db, 'stock_movements', movId), {
        productId,
        productName: clampString(productName, 140),
        sku: clampString(sku, 50),
        type: movType,
        quantity,
        previousStock: prevStock,
        newStock: nextStock,
        reason: clampString(reason, 250),
        orderId: null,
        actorEmail: clampString(actorEmail, 120),
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Salve o catálogo')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'stock_movements');
  }
}

// ============================================================================
// 6. CLIENTES (/customers)
// ============================================================================

export function subscribeCustomers(onData: (items: Customer[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'customers'),
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'customers')
  );
}

export async function saveCustomer(
  customerId: string,
  data: Omit<Customer, 'id'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'customers', customerId), {
      name: clampString(data.name, 120),
      phone: clampString(data.phone, 30),
      email: clampString(data.email || '', 120),
      address: data.address ?? null,
      totalOrders: Math.max(0, Number(data.totalOrders || 0)),
      totalSpent: Math.max(0, Number(data.totalSpent || 0)),
      lastOrderAt: clampString(data.lastOrderAt || '', 40),
      notes: clampString(data.notes || '', 500),
      createdAt: data.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `customers/${customerId}`);
  }
}

export async function syncCustomersBatch(orders: Order[]): Promise<number> {
  try {
    const agg = new Map<string, Omit<Customer, 'id'>>();
    for (const o of orders) {
      const digits = o.customerPhone.replace(/\D/g, '');
      if (!digits) continue;
      const id = `cust_${digits}`;
      const prev = agg.get(id);
      const orderIso = toDate(o.createdAt)?.toISOString() || new Date().toISOString();
      const validTotal = o.status === 'cancelled' ? 0 : Number(o.total || 0);
      const validCount = o.status === 'cancelled' ? 0 : 1;

      agg.set(id, {
        name: clampString(o.customerName, 120),
        phone: clampString(o.customerPhone, 30),
        email: clampString(o.customerEmail || prev?.email || '', 120),
        address: o.address || prev?.address || null,
        totalOrders: (prev?.totalOrders || 0) + validCount,
        totalSpent: Math.round(((prev?.totalSpent || 0) + validTotal) * 100) / 100,
        lastOrderAt:
          !prev?.lastOrderAt || orderIso > prev.lastOrderAt ? orderIso : prev.lastOrderAt,
        notes: prev?.notes || '',
      });
    }

    const batch = writeBatch(db);
    for (const [id, data] of agg.entries()) {
      batch.set(doc(db, 'customers', id), {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return agg.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'customers');
  }
}

// ============================================================================
// 7. USUÁRIOS RBAC & AUDITORIA (/staff_users, /audit_logs)
// ============================================================================

export async function fetchStaffUserByEmail(email: string): Promise<StaffUser | null> {
  try {
    const snap = await getDoc(doc(db, 'staff_users', email.toLowerCase()));
    return snap.exists() ? (snap.data() as StaffUser) : null;
  } catch {
    return null;
  }
}

export function subscribeStaffUsers(onData: (items: StaffUser[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'staff_users'),
    (snap) => onData(snap.docs.map((d) => d.data() as StaffUser)),
    (error) => handleFirestoreError(error, OperationType.LIST, 'staff_users')
  );
}

export async function saveStaffUser(data: StaffUser): Promise<void> {
  const email = data.email.trim().toLowerCase();
  try {
    await setDoc(doc(db, 'staff_users', email), {
      email,
      name: clampString(data.name, 100),
      role: data.role,
      active: Boolean(data.active),
      createdAt: data.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staff_users/${email}`);
  }
}

export async function deleteStaffUser(email: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'staff_users', email.toLowerCase()));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `staff_users/${email}`);
  }
}

export function subscribeAuditLogs(onData: (items: AuditLog[]) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc')),
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }))),
    (error) => handleFirestoreError(error, OperationType.LIST, 'audit_logs')
  );
}

export async function createAuditLog(params: {
  actorEmail: string;
  actorName: string;
  actorRole: StaffRole;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
}): Promise<void> {
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    await setDoc(doc(db, 'audit_logs', logId), {
      actorEmail: clampString(params.actorEmail.toLowerCase(), 120),
      actorName: clampString(params.actorName, 100),
      actorRole: params.actorRole,
      action: clampString(params.action, 120),
      targetType: clampString(params.targetType, 60),
      targetId: clampString(params.targetId, 128),
      details: clampString(params.details, 500),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.error('Erro ao registrar auditoria:', err);
  }
}

// ============================================================================
// 8. INICIALIZAÇÃO ESTRUTURADA & BACKUP/RESTORE
// ============================================================================

export async function seedInitialStoreData(): Promise<boolean> {
  try {
    const [settingsSnap, catsSnap, brandsSnap, prodsSnap] = await Promise.all([
      getDoc(doc(db, 'settings', 'store')),
      getDocs(query(collection(db, 'categories'), limit(1))),
      getDocs(query(collection(db, 'brands'), limit(1))),
      getDocs(query(collection(db, 'products'), limit(1))),
    ]);

    const batch = writeBatch(db);
    let wroteAny = false;

    if (!settingsSnap.exists()) {
      batch.set(doc(db, 'settings', 'store'), sanitizeStoreSettingsPayload(DEFAULT_STORE_SETTINGS));
      wroteAny = true;
    }
    if (catsSnap.empty) {
      for (const cat of DEFAULT_CATEGORIES) {
        const { id, ...rest } = cat;
        batch.set(doc(db, 'categories', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      wroteAny = true;
    }
    if (brandsSnap.empty) {
      for (const br of DEFAULT_BRANDS) {
        const { id, ...rest } = br;
        batch.set(doc(db, 'brands', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      wroteAny = true;
    }
    if (prodsSnap.empty) {
      for (const prod of DEFAULT_PRODUCTS) {
        const { id, ...rest } = prod;
        batch.set(doc(db, 'products', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      wroteAny = true;
    }

    if (wroteAny) {
      await batch.commit();
    }
    return wroteAny;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedInitialStoreData');
  }
}

export async function restoreStoreSnapshot(parsed: {
  settings: StoreSettings;
  categories?: Category[];
  brands?: Brand[];
  products: Product[];
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'settings', 'store'), sanitizeStoreSettingsPayload(parsed.settings));

    if (Array.isArray(parsed.categories)) {
      for (const cat of parsed.categories) {
        const { id, ...rest } = cat;
        if (!id) continue;
        batch.set(doc(db, 'categories', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (Array.isArray(parsed.brands)) {
      for (const br of parsed.brands) {
        const { id, ...rest } = br;
        if (!id) continue;
        batch.set(doc(db, 'brands', id), {
          ...rest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    for (const prod of parsed.products) {
      const { id, ...rest } = prod;
      if (!id) continue;
      batch.set(doc(db, 'products', id), {
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'restoreStoreSnapshot');
  }
}
