import React from 'react';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatBRL } from '../lib/formatters';
import { ProductMedia } from './ProductMedia';

interface CartDrawerProps {
  onCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({ onCheckout }) => {
  const {
    settings,
    cart,
    cartCount,
    cartSubtotal,
    isCartOpen,
    setIsCartOpen,
    updateCartQuantity,
    removeFromCart,
  } = useStore();

  if (!isCartOpen) return null;

  const freeThreshold = settings.freeShippingThreshold || 0;
  const remainingForFree = Math.max(0, freeThreshold - cartSubtotal);
  const belowMinOrder = settings.minOrderValue > 0 && cartSubtotal < settings.minOrderValue;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs">
      <div
        className="w-full max-w-md bg-[#FAF9F6] h-full flex flex-col border-l border-stone-200 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Sacola de compras"
      >
        <div className="px-6 py-4 bg-white border-b border-stone-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#1E6B52]" />
            <h2 className="font-serif text-xl font-semibold text-[#14261C]">
              Sua sacola ({cartCount})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsCartOpen(false)}
            aria-label="Fechar sacola"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {freeThreshold > 0 && cart.length > 0 && (
          <div className="px-6 py-2.5 bg-[#EEF4F1] border-b border-[#1E6B52]/15 text-xs text-[#14261C]">
            {remainingForFree > 0 ? (
              <span>
                Faltam <strong className="tabular-nums">{formatBRL(remainingForFree)}</strong> para
                ganhar frete grátis na entrega.
              </span>
            ) : (
              <span className="font-semibold text-[#1E6B52]">
                Parabéns! Seu pedido já atingiu frete grátis na entrega.
              </span>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {cart.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-full bg-stone-200/70 flex items-center justify-center text-stone-500">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <p className="text-base font-medium text-[#14261C]">Sua sacola está vazia</p>
              <p className="text-sm text-stone-500 max-w-xs mx-auto">
                Adicione rações, petiscos ou acessórios do catálogo para iniciar seu pedido.
              </p>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="mt-2 px-5 py-2.5 bg-[#14261C] text-white text-sm font-medium rounded-lg hover:bg-stone-800 cursor-pointer"
              >
                Continuar comprando
              </button>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={`${item.productId}-${item.variantId || 'std'}`}
                className="bg-white border border-stone-200 rounded-xl p-3.5 flex gap-3.5"
              >
                <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#F3F2ED] shrink-0">
                  <ProductMedia src={item.image} alt={item.name} />
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[#14261C] leading-snug line-clamp-2">
                        {item.name}
                      </h3>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {item.variantLabel} · {formatBRL(item.unitPrice)} un.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.productId, item.variantId)}
                      aria-label={`Remover ${item.name}`}
                      className="p-1.5 text-stone-400 hover:text-rose-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center border border-stone-200 rounded-lg bg-[#FAF9F6]">
                      <button
                        type="button"
                        onClick={() =>
                          updateCartQuantity(item.productId, item.variantId, item.quantity - 1)
                        }
                        aria-label="Diminuir"
                        className="p-1.5 text-stone-600 hover:text-[#14261C] cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center text-xs font-semibold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateCartQuantity(item.productId, item.variantId, item.quantity + 1)
                        }
                        aria-label="Aumentar"
                        className="p-1.5 text-stone-600 hover:text-[#14261C] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <span className="text-sm font-bold text-[#14261C] tabular-nums">
                      {formatBRL(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-6 bg-white border-t border-stone-200 space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex items-center justify-between text-stone-600">
                <span>Subtotal dos produtos</span>
                <span className="font-semibold text-[#14261C] tabular-nums">
                  {formatBRL(cartSubtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Entrega ou retirada</span>
                <span>Calculado no checkout</span>
              </div>
            </div>

            {belowMinOrder && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Pedido mínimo de {formatBRL(settings.minOrderValue)}. Adicione mais{' '}
                {formatBRL(settings.minOrderValue - cartSubtotal)} para finalizar.
              </p>
            )}

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                disabled={belowMinOrder}
                onClick={() => {
                  setIsCartOpen(false);
                  onCheckout();
                }}
                className="w-full py-3 px-4 bg-[#1E6B52] hover:bg-[#16523E] disabled:bg-stone-300 text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Finalizar pedido</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="w-full py-2.5 px-4 bg-white border border-stone-300 hover:bg-stone-50 text-stone-700 text-sm font-medium rounded-lg transition-colors cursor-pointer"
              >
                Continuar comprando
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
