import React, { useState } from 'react';
import { Menu, ShieldCheck, ShoppingBag, Store, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatBRL } from '../lib/formatters';

interface HeaderProps {
  activeView: 'store' | 'admin';
  onNavigate: (view: 'store' | 'admin', sectionId?: string) => void;
}

export const Header: React.FC<HeaderProps> = ({ activeView, onNavigate }) => {
  const { settings, cartCount, cartSubtotal, setIsCartOpen } = useStore();
  const [stripVisible, setStripVisible] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLink = (view: 'store' | 'admin', sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigate(view, sectionId);
  };

  return (
    <div className="sticky top-0 z-40">
      {stripVisible && settings.promoStripText && activeView === 'store' && (
        <div className="bg-[#14261C] text-[#FAF9F6] text-xs px-3 sm:px-4 h-9 flex items-center justify-between gap-2 sm:gap-4">
          <div className="w-5 hidden sm:block" aria-hidden="true" />
          <p className="truncate text-center font-medium tracking-wide min-w-0 flex-1">
            {settings.promoStripText}
          </p>
          <button
            type="button"
            onClick={() => setStripVisible(false)}
            aria-label="Fechar aviso"
            className="text-white/70 hover:text-white p-1 shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <header className="bg-[#FAF9F6]/95 backdrop-blur-md border-b border-stone-200/80">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleLink('store', 'topo')}
            className="font-serif text-lg sm:text-2xl font-semibold tracking-tight text-[#14261C] truncate min-w-0 cursor-pointer text-left"
          >
            {settings.storeName}
          </button>

          {/* Zone 2: 4 concise single-line nav links (Desktop) */}
          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600"
          >
            <button
              type="button"
              onClick={() => handleLink('store', 'catalogo')}
              className="hover:text-[#14261C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Catálogo
            </button>
            <button
              type="button"
              onClick={() => handleLink('store', 'promocoes')}
              className="hover:text-[#14261C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Promoções
            </button>
            <button
              type="button"
              onClick={() => handleLink('store', 'entrega')}
              className="hover:text-[#14261C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Entrega
            </button>
            <button
              type="button"
              onClick={() => handleLink(activeView === 'admin' ? 'store' : 'admin')}
              className={`hover:text-[#14261C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'admin' ? 'text-[#1E6B52] font-semibold underline' : ''
              }`}
            >
              {activeView === 'admin' ? 'Ver Loja' : 'Painel Admin'}
            </button>
          </nav>

          {/* Zone 3: 1 primary CTA + mobile menu toggle */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 bg-[#1E6B52] hover:bg-[#16523E] text-white text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E6B52]"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span className="tabular-nums">
                Sacola ({cartCount})
                {cartCount > 0 ? (
                  <span className="hidden sm:inline"> · {formatBRL(cartSubtotal)}</span>
                ) : null}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden p-2 rounded-lg border border-stone-200 text-[#14261C] hover:bg-stone-100 cursor-pointer shrink-0"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Always-visible compact top navigation bar for mobile */}
        <nav
          aria-label="Menu rápido mobile"
          className="md:hidden border-t border-stone-200/70 bg-[#FAF9F6] px-3 py-1.5 flex items-center justify-between gap-2 overflow-x-auto"
        >
          <div className="flex items-center gap-3 text-xs font-medium text-stone-700 shrink-0">
            <button
              type="button"
              onClick={() => handleLink('store', 'catalogo')}
              className="py-1 px-1.5 hover:text-[#14261C] whitespace-nowrap cursor-pointer"
            >
              Catálogo
            </button>
            <button
              type="button"
              onClick={() => handleLink('store', 'promocoes')}
              className="py-1 px-1.5 hover:text-[#14261C] whitespace-nowrap cursor-pointer"
            >
              Promoções
            </button>
            <button
              type="button"
              onClick={() => handleLink('store', 'entrega')}
              className="py-1 px-1.5 hover:text-[#14261C] whitespace-nowrap cursor-pointer"
            >
              Entrega
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleLink(activeView === 'admin' ? 'store' : 'admin')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeView === 'admin'
                ? 'bg-[#14261C] text-white'
                : 'bg-[#EEF4F1] text-[#1E6B52] hover:bg-[#dfe9e4]'
            }`}
          >
            {activeView === 'admin' ? (
              <>
                <Store className="w-3.5 h-3.5" />
                <span>Ver Loja</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Painel Admin</span>
              </>
            )}
          </button>
        </nav>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-stone-200 bg-[#FAF9F6] px-4 py-3 space-y-1">
            <button
              type="button"
              onClick={() => handleLink('store', 'catalogo')}
              className="w-full text-left px-3 py-2.5 text-sm font-medium text-[#14261C] rounded-lg hover:bg-stone-100 cursor-pointer"
            >
              Catálogo de Produtos
            </button>
            <button
              type="button"
              onClick={() => handleLink('store', 'promocoes')}
              className="w-full text-left px-3 py-2.5 text-sm font-medium text-[#14261C] rounded-lg hover:bg-stone-100 cursor-pointer"
            >
              Ofertas e Promoções
            </button>
            <button
              type="button"
              onClick={() => handleLink('store', 'entrega')}
              className="w-full text-left px-3 py-2.5 text-sm font-medium text-[#14261C] rounded-lg hover:bg-stone-100 cursor-pointer"
            >
              Entrega e Retirada
            </button>
            <button
              type="button"
              onClick={() => handleLink(activeView === 'admin' ? 'store' : 'admin')}
              className="w-full text-left px-3 py-2.5 text-sm font-semibold text-[#1E6B52] rounded-lg hover:bg-stone-100 cursor-pointer"
            >
              {activeView === 'admin' ? 'Voltar para a Loja' : 'Painel Administrativo'}
            </button>
          </div>
        )}
      </header>
    </div>
  );
};
