import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createAuditLog,
  seedInitialStoreData,
  subscribeBrands,
  subscribeCategories,
  subscribeProducts,
  subscribeStoreSettings,
} from '../lib/firestoreService';
import {
  DEFAULT_BRANDS,
  DEFAULT_CATEGORIES,
  DEFAULT_PRODUCTS,
  DEFAULT_STORE_SETTINGS,
} from '../lib/seedData';
import { Brand, CartItem, Category, Product, ProductVariant, StoreSettings } from '../types/petshop';
import { useAuth } from './AuthContext';

interface StoreContextValue {
  settings: StoreSettings;
  categories: Category[];
  brands: Brand[];
  products: Product[];
  loadingStore: boolean;
  isUsingStarterFallback: boolean;
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  addToCart: (product: Product, variant?: ProductVariant, quantity?: number) => void;
  updateCartQuantity: (productId: string, variantId: string | undefined, quantity: number) => void;
  removeFromCart: (productId: string, variantId: string | undefined) => void;
  clearCart: () => void;
  seedInitialDatabase: () => Promise<void>;
  logAdminAction: (action: string, targetType: string, targetId: string, details: string) => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);
const CART_STORAGE_KEY = 'pata_nobre_cart_v1';

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, staffProfile, role, isAdmin } = useAuth();
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [hasDbSettings, setHasDbSettings] = useState(false);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [brands, setBrands] = useState<Brand[]>(DEFAULT_BRANDS);
  const [products, setProducts] = useState<Product[]>(DEFAULT_PRODUCTS);
  const [hasDbProducts, setHasDbProducts] = useState(false);
  const [loadingStore, setLoadingStore] = useState(true);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const autoSeedAttempted = useRef(false);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {
      // Ignore storage error
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage error
    }
  }, [cart]);

  useEffect(() => {
    const unsubSettings = subscribeStoreSettings(
      (dbSettings) => {
        if (dbSettings) {
          setSettings({ ...DEFAULT_STORE_SETTINGS, ...dbSettings });
          setHasDbSettings(true);
        } else {
          setHasDbSettings(false);
        }
        setLoadingStore(false);
      },
      (error) => {
        console.error('Erro ao carregar configurações:', error);
        setLoadingStore(false);
      }
    );

    const unsubCategories = subscribeCategories((items) => {
      setCategories(items.length > 0 ? items : DEFAULT_CATEGORIES);
    });

    const unsubBrands = subscribeBrands((items) => {
      setBrands(items.length > 0 ? items : DEFAULT_BRANDS);
    });

    const unsubProducts = subscribeProducts((items) => {
      if (items.length > 0) {
        setProducts(items);
        setHasDbProducts(true);
      } else {
        setProducts(DEFAULT_PRODUCTS);
        setHasDbProducts(false);
      }
    });

    return () => {
      unsubSettings();
      unsubCategories();
      unsubBrands();
      unsubProducts();
    };
  }, []);

  const logAdminAction = async (
    action: string,
    targetType: string,
    targetId: string,
    details: string
  ) => {
    if (!user?.email || !role || role === 'customer') return;
    await createAuditLog({
      actorEmail: user.email,
      actorName: staffProfile?.name || user.displayName || 'Equipe',
      actorRole: role,
      action,
      targetType,
      targetId,
      details,
    });
  };

  const seedInitialDatabase = async () => {
    if (!isAdmin) return;
    const wrote = await seedInitialStoreData();
    if (wrote) {
      await logAdminAction(
        'Inicialização de catálogo demonstrativo',
        'system',
        'seed_initial',
        'Dados iniciais de configurações, categorias, marcas e produtos gravados no Firestore.'
      );
    }
  };

  // Auto-persist starter store data to Firestore on first admin login if empty
  useEffect(() => {
    if (isAdmin && !loadingStore && (!hasDbProducts || !hasDbSettings) && !autoSeedAttempted.current) {
      autoSeedAttempted.current = true;
      seedInitialDatabase().catch((err) => {
        console.error('Falha na inicialização automática do Firestore:', err);
      });
    }
  }, [isAdmin, loadingStore, hasDbProducts, hasDbSettings]);

  // Re-sync cart prices and availability whenever live catalog updates
  useEffect(() => {
    setCart((prev) =>
      prev
        .map<CartItem | null>((item) => {
          const prod = products.find((p) => p.id === item.productId && p.active);
          if (!prod) return null;
          const baseEffective =
            prod.promoPrice && prod.promoPrice > 0 && prod.promoPrice < prod.price
              ? prod.promoPrice
              : prod.price;
          const variant = item.variantId
            ? prod.variants.find((v) => v.id === item.variantId)
            : undefined;
          const unitPrice = Math.max(0.01, baseEffective + (variant?.priceDelta || 0));
          const originalPrice = Math.max(0.01, prod.price + (variant?.priceDelta || 0));
          const maxStock = variant ? variant.stock : prod.stock;
          if (maxStock <= 0) return null;
          return {
            ...item,
            name: prod.name,
            image: prod.images[0] || '',
            unitPrice: Math.round(unitPrice * 100) / 100,
            originalPrice: Math.round(originalPrice * 100) / 100,
            maxStock,
            quantity: Math.min(item.quantity, maxStock),
          };
        })
        .filter((item): item is CartItem => item !== null)
    );
  }, [products]);

  const addToCart = (product: Product, variant?: ProductVariant, quantity = 1) => {
    const selectedVariant = variant || product.variants[0];
    const baseEffective =
      product.promoPrice && product.promoPrice > 0 && product.promoPrice < product.price
        ? product.promoPrice
        : product.price;
    const unitPrice = Math.max(0.01, baseEffective + (selectedVariant?.priceDelta || 0));
    const originalPrice = Math.max(0.01, product.price + (selectedVariant?.priceDelta || 0));
    const maxStock = selectedVariant ? selectedVariant.stock : product.stock;
    if (maxStock <= 0) return;

    const variantId = selectedVariant?.id;
    const variantLabel = selectedVariant?.label || 'Padrão';
    const sku = selectedVariant?.skuSuffix ? `${product.sku}-${selectedVariant.skuSuffix}` : product.sku;

    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id && i.variantId === variantId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          quantity: Math.min(maxStock, next[idx].quantity + quantity),
          maxStock,
        };
        return next;
      }
      return [
        ...prev,
        {
          productId: product.id,
          variantId,
          variantLabel,
          sku,
          name: product.name,
          unitPrice: Math.round(unitPrice * 100) / 100,
          originalPrice: Math.round(originalPrice * 100) / 100,
          image: product.images[0] || '',
          quantity: Math.min(maxStock, quantity),
          maxStock,
        },
      ];
    });
    setIsCartOpen(true);
  };

  const updateCartQuantity = (productId: string, variantId: string | undefined, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(productId, variantId);
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId && item.variantId === variantId
          ? { ...item, quantity: Math.min(item.maxStock, quantity) }
          : item
      )
    );
  };

  const removeFromCart = (productId: string, variantId: string | undefined) => {
    setCart((prev) => prev.filter((item) => !(item.productId === productId && item.variantId === variantId)));
  };

  const clearCart = () => setCart([]);

  const cartCount = useMemo(() => cart.reduce((acc, item) => acc + item.quantity, 0), [cart]);
  const cartSubtotal = useMemo(
    () => Math.round(cart.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0) * 100) / 100,
    [cart]
  );

  const isUsingStarterFallback = !hasDbProducts || !hasDbSettings;

  return (
    <StoreContext.Provider
      value={{
        settings,
        categories,
        brands,
        products,
        loadingStore,
        isUsingStarterFallback,
        cart,
        cartCount,
        cartSubtotal,
        isCartOpen,
        setIsCartOpen,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        seedInitialDatabase,
        logAdminAction,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore deve ser utilizado dentro de StoreProvider.');
  return ctx;
}
