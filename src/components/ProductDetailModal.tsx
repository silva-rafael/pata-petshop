import React, { useState } from 'react';
import { Minus, Plus, ShoppingBag, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatBRL } from '../lib/formatters';
import { Product, ProductVariant } from '../types/petshop';
import { ProductMedia } from './ProductMedia';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({ product, onClose }) => {
  const { addToCart } = useStore();
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(
    product?.variants[0]?.id
  );
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);

  if (!product) return null;

  const selectedVariant: ProductVariant | undefined =
    product.variants.find((v) => v.id === selectedVariantId) || product.variants[0];

  const hasPromo =
    typeof product.promoPrice === 'number' &&
    product.promoPrice > 0 &&
    product.promoPrice < product.price;
  const baseEffective = hasPromo ? Number(product.promoPrice) : product.price;
  const finalPrice = Math.max(0.01, baseEffective + (selectedVariant?.priceDelta || 0));
  const originalPrice = Math.max(0.01, product.price + (selectedVariant?.priceDelta || 0));
  const availableStock = selectedVariant ? selectedVariant.stock : product.stock;
  const isAvailable = product.active && availableStock > 0;

  const skuDisplay = selectedVariant?.skuSuffix
    ? `${product.sku}-${selectedVariant.skuSuffix}`
    : product.sku;

  const images = product.images && product.images.length > 0 ? product.images : [''];
  const currentImg = images[activeImageIdx] || images[0];

  const handleAdd = () => {
    if (!isAvailable) return;
    addToCart(product, selectedVariant, quantity);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      <div className="bg-white border border-stone-200 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 sticky top-0 bg-white z-10">
          <div className="flex items-center gap-2 text-xs text-stone-500">
            <span>{product.categoryName}</span>
            <span aria-hidden="true">·</span>
            <span>{product.brandName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{skuDisplay}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 p-6 sm:p-8 items-start">
          {/* Gallery */}
          <div className="space-y-3">
            <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#F3F2ED] border border-stone-200/70">
              <ProductMedia
                src={currentImg}
                alt={product.name}
                categoryName={product.categoryName}
                brandName={product.brandName}
              />
            </div>

            {images.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {images.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`w-16 h-16 rounded-lg overflow-hidden border shrink-0 cursor-pointer ${
                      activeImageIdx === idx
                        ? 'border-[#1E6B52] ring-2 ring-[#1E6B52]/20'
                        : 'border-stone-200 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <ProductMedia
                      src={imgUrl}
                      alt={`${product.name} foto ${idx + 1}`}
                      categoryName={product.categoryName}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Contiguous Purchase Module */}
          <div className="space-y-5">
            <div>
              <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#14261C] text-balance leading-tight">
                {product.name}
              </h2>
              <div className="mt-3 flex items-baseline gap-3">
                <span className="text-2xl font-bold text-[#14261C] tabular-nums">
                  {formatBRL(finalPrice)}
                </span>
                {hasPromo && (
                  <span className="text-sm text-stone-400 line-through tabular-nums">
                    {formatBRL(originalPrice)}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-xs text-stone-500">
                {isAvailable
                  ? `Disponível em estoque (${availableStock} un.)`
                  : 'Produto temporariamente esgotado'}
              </p>
            </div>

            {product.variants.length > 0 && (
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-stone-700">
                  Selecione a opção:
                </span>
                <div className="flex flex-wrap gap-2">
                  {product.variants.map((variant) => {
                    const active = selectedVariant?.id === variant.id;
                    const out = variant.stock <= 0;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        disabled={out}
                        onClick={() => {
                          setSelectedVariantId(variant.id);
                          setQuantity(1);
                        }}
                        className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[#14261C] text-white border-[#14261C]'
                            : out
                            ? 'bg-stone-100 text-stone-400 border-stone-200 cursor-not-allowed line-through'
                            : 'bg-white text-stone-700 border-stone-300 hover:border-[#14261C]'
                        }`}
                      >
                        {variant.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <p className="text-sm text-stone-600 leading-relaxed">{product.description}</p>

            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="inline-flex items-center justify-between border border-stone-300 rounded-lg bg-white px-2 h-11">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Diminuir quantidade"
                  className="p-2 text-stone-600 hover:text-[#14261C] cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-10 text-center text-sm font-semibold tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, availableStock), q + 1))}
                  aria-label="Aumentar quantidade"
                  className="p-2 text-stone-600 hover:text-[#14261C] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={!isAvailable}
                onClick={handleAdd}
                className="flex-1 h-11 px-6 bg-[#1E6B52] hover:bg-[#16523E] disabled:bg-stone-300 text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>
                  {isAvailable
                    ? `Adicionar · ${formatBRL(finalPrice * quantity)}`
                    : 'Indisponível'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
