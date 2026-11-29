import React, { useMemo, useState } from 'react';
import {
  Clock,
  Instagram,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { buildWhatsAppUrl, formatBRL } from '../lib/formatters';
import { Product } from '../types/petshop';
import { ProductDetailModal } from './ProductDetailModal';
import { ProductMedia } from './ProductMedia';

type CatalogTab = 'all' | 'bestsellers' | 'promos' | 'new';
type PriceFilter = 'all' | 'under50' | '50to150' | 'over150';

export const Storefront: React.FC = () => {
  const { settings, categories, brands, products, addToCart } = useStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedBrandId, setSelectedBrandId] = useState<string>('all');
  const [priceFilter, setPriceFilter] = useState<PriceFilter>('all');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [activeTab, setActiveTab] = useState<CatalogTab>('all');
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [lgpdOpen, setLgpdOpen] = useState(false);

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);
  const promoProducts = useMemo(
    () =>
      activeProducts.filter(
        (p) => typeof p.promoPrice === 'number' && p.promoPrice > 0 && p.promoPrice < p.price
      ),
    [activeProducts]
  );
  const bestSellers = useMemo(
    () => activeProducts.filter((p) => p.bestSeller).slice(0, 6),
    [activeProducts]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeProducts.filter((prod) => {
      if (activeTab === 'bestsellers' && !prod.bestSeller) return false;
      if (
        activeTab === 'promos' &&
        !(typeof prod.promoPrice === 'number' && prod.promoPrice > 0 && prod.promoPrice < prod.price)
      ) {
        return false;
      }
      if (activeTab === 'new' && !prod.newArrival) return false;
      if (selectedCategoryId !== 'all' && prod.categoryId !== selectedCategoryId) return false;
      if (selectedBrandId !== 'all' && prod.brandId !== selectedBrandId) return false;

      const effectivePrice =
        prod.promoPrice && prod.promoPrice > 0 && prod.promoPrice < prod.price
          ? prod.promoPrice
          : prod.price;

      if (priceFilter === 'under50' && effectivePrice >= 50) return false;
      if (priceFilter === '50to150' && (effectivePrice < 50 || effectivePrice > 150)) return false;
      if (priceFilter === 'over150' && effectivePrice <= 150) return false;

      if (onlyAvailable && prod.stock <= 0) return false;

      if (q) {
        const hay = `${prod.name} ${prod.brandName} ${prod.categoryName} ${prod.sku}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    activeProducts,
    activeTab,
    selectedCategoryId,
    selectedBrandId,
    priceFilter,
    onlyAvailable,
    searchQuery,
  ]);

  const directWaUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    `Olá! Gostaria de tirar uma dúvida sobre produtos da ${settings.storeName}.`
  );

  const renderProductCard = (product: Product) => {
    const hasPromo =
      typeof product.promoPrice === 'number' &&
      product.promoPrice > 0 &&
      product.promoPrice < product.price;
    const effectivePrice = hasPromo ? Number(product.promoPrice) : product.price;
    const inStock = product.stock > 0;

    return (
      <article
        key={product.id}
        className="group bg-white border border-stone-200/90 rounded-2xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
      >
        <button
          type="button"
          onClick={() => setDetailProduct(product)}
          className="aspect-[4/3] w-full bg-[#F3F2ED] overflow-hidden relative cursor-pointer text-left"
        >
          <ProductMedia
            src={product.images[0]}
            alt={product.name}
            categoryName={product.categoryName}
            brandName={product.brandName}
            className="transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </button>

        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs text-stone-500">
              <span className="truncate">{product.brandName}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{product.categoryName}</span>
            </div>

            <button
              type="button"
              onClick={() => setDetailProduct(product)}
              className="text-left block w-full cursor-pointer"
            >
              <h3 className="text-base font-semibold text-[#14261C] leading-snug line-clamp-2 group-hover:text-[#1E6B52] transition-colors">
                {product.name}
              </h3>
            </button>

            <div className="text-xs text-stone-500 flex items-center gap-2 pt-0.5">
              <span>{inStock ? 'Em estoque' : 'Esgotado'}</span>
              {hasPromo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-amber-700">Oferta</span>
                </>
              )}
              {product.newArrival && !hasPromo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#1E6B52]">Lançamento</span>
                </>
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-3">
            <div>
              <div className="text-base font-bold text-[#14261C] tabular-nums">
                {formatBRL(effectivePrice)}
              </div>
              {hasPromo && (
                <div className="text-xs text-stone-400 line-through tabular-nums">
                  {formatBRL(product.price)}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!inStock}
              onClick={() => addToCart(product, product.variants[0], 1)}
              className="px-4 py-2 bg-[#1E6B52] hover:bg-[#16523E] disabled:bg-stone-200 disabled:text-stone-500 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>{inStock ? 'Adicionar' : 'Esgotado'}</span>
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div id="topo" className="min-h-screen flex flex-col">
      {/* 1. Hero Campaign & Search */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-8 pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch bg-white border border-stone-200/90 rounded-2xl overflow-hidden">
          <div className="lg:col-span-6 p-6 sm:p-10 lg:p-12 flex flex-col justify-center space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-semibold tracking-wide text-[#1E6B52]">
                {settings.tagline}
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold text-[#14261C] leading-[1.12] text-balance">
                {settings.bannerTitle}
              </h1>
              <p className="text-sm sm:text-base text-stone-600 leading-relaxed max-w-xl">
                {settings.bannerSubtitle}
              </p>
            </div>

            {/* Integrated Search Bar */}
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  const el = document.getElementById('catalogo');
                  if (el && e.target.value.length === 1) {
                    el.scrollIntoView({ behavior: 'smooth' });
                  }
                }}
                placeholder="Buscar ração, petisco, antipulgas, cama..."
                aria-label="Pesquisar produtos"
                className="w-full h-12 pl-10 pr-4 bg-[#FAF9F6] border border-stone-300 rounded-xl text-sm focus:outline-none focus:border-[#1E6B52]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href="#catalogo"
                className="px-6 py-3 bg-[#14261C] hover:bg-stone-800 text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                {settings.bannerCta || 'Explorar catálogo'}
              </a>
              <a
                href={directWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-3 bg-white border border-stone-300 hover:border-[#1E6B52] text-[#14261C] text-sm font-medium rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-4 h-4 text-[#1E6B52]" />
                <span>Falar no WhatsApp</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-6 min-h-[280px] lg:min-h-[440px] relative bg-[#EAE7E0]">
            <ProductMedia
              src={settings.bannerImageUrl}
              alt="Cão e gato descansando ao lado de cama e comedouros"
              className="w-full h-full lg:h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* 2. Featured Categories Bar */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-8">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#14261C]">
            Categorias em destaque
          </h2>
          {selectedCategoryId !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className="text-xs font-medium text-[#1E6B52] hover:underline cursor-pointer"
            >
              Ver todas as categorias
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          <button
            type="button"
            onClick={() => {
              setSelectedCategoryId('all');
              document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className={`px-4 py-2.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategoryId === 'all'
                ? 'bg-[#14261C] text-white border-[#14261C]'
                : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
            }`}
          >
            Todas
          </button>
          {categories
            .filter((c) => c.active)
            .map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategoryId(cat.id);
                  document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className={`px-4 py-2.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategoryId === cat.id
                    ? 'bg-[#1E6B52] text-white border-[#1E6B52]'
                    : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                }`}
              >
                {cat.name}
              </button>
            ))}
        </div>
      </section>

      {/* 3. Best Sellers & Promotional Highlights */}
      {promoProducts.length > 0 && (
        <section id="promocoes" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-12">
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#14261C]">
                Ofertas selecionadas e mais vendidos
              </h2>
              <p className="text-sm text-stone-500 mt-1">
                Produtos em destaque com condições especiais para pedido direto.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveTab('promos');
                document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="text-xs font-semibold text-[#1E6B52] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ver todas as ofertas
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {(promoProducts.length >= 3 ? promoProducts.slice(0, 3) : bestSellers.slice(0, 3)).map(
              renderProductCard
            )}
          </div>
        </section>
      )}

      {/* 4. Full Dynamic Catalog with Filters */}
      <section id="catalogo" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-14">
        <div className="border-t border-stone-200 pt-10 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#14261C]">
                Catálogo completo
              </h2>
              <p className="text-sm text-stone-500 mt-1 tabular-nums">
                {filteredProducts.length}{' '}
                {filteredProducts.length === 1 ? 'produto encontrado' : 'produtos encontrados'}
              </p>
            </div>

            {/* Segmented Tab Filter */}
            <div className="inline-flex items-center gap-1 p-1 bg-stone-200/70 rounded-xl overflow-x-auto max-w-full">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'bestsellers', label: 'Mais vendidos' },
                  { id: 'promos', label: 'Em promoção' },
                  { id: 'new', label: 'Lançamentos' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-white text-[#14261C] shadow-xs'
                      : 'text-stone-600 hover:text-[#14261C]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Filter Bar */}
          <div className="bg-white border border-stone-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar por nome, marca ou SKU..."
                className="w-full h-10 pl-9 pr-3 border border-stone-200 rounded-lg text-sm focus:outline-none focus:border-[#1E6B52]"
              />
            </div>

            <select
              value={selectedBrandId}
              onChange={(e) => setSelectedBrandId(e.target.value)}
              aria-label="Filtrar por marca"
              className="h-10 px-3 border border-stone-200 rounded-lg text-sm bg-white focus:outline-none focus:border-[#1E6B52]"
            >
              <option value="all">Todas as marcas</option>
              {brands
                .filter((b) => b.active)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
            </select>

            <select
              value={priceFilter}
              onChange={(e) => setPriceFilter(e.target.value as PriceFilter)}
              aria-label="Filtrar por preço"
              className="h-10 px-3 border border-stone-200 rounded-lg text-sm bg-white focus:outline-none focus:border-[#1E6B52]"
            >
              <option value="all">Qualquer preço</option>
              <option value="under50">Até R$ 50,00</option>
              <option value="50to150">De R$ 50,00 a R$ 150,00</option>
              <option value="over150">Acima de R$ 150,00</option>
            </select>

            <label className="flex items-center gap-2 text-xs font-medium text-stone-700 px-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyAvailable}
                onChange={(e) => setOnlyAvailable(e.target.checked)}
                className="w-4 h-4 accent-[#1E6B52]"
              />
              <span>Apenas disponíveis</span>
            </label>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center space-y-3">
              <p className="font-serif text-xl text-[#14261C]">
                Nenhum produto encontrado com esses filtros
              </p>
              <p className="text-sm text-stone-500">
                Tente limpar os filtros para visualizar todo o catálogo da loja.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategoryId('all');
                  setSelectedBrandId('all');
                  setPriceFilter('all');
                  setOnlyAvailable(false);
                  setActiveTab('all');
                }}
                className="px-4 py-2 bg-[#14261C] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProducts.map(renderProductCard)}
            </div>
          )}
        </div>
      </section>

      {/* 5. Delivery & Pickup Info */}
      <section id="entrega" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-16">
        <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 text-[#1E6B52]">
              <Truck className="w-5 h-5" />
              <h2 className="font-serif text-2xl font-semibold text-[#14261C]">
                Entrega rápida e retirada na loja
              </h2>
            </div>
            <p className="text-sm text-stone-600 leading-relaxed">
              Escolha entre receber seu pedido em casa com motoboy próprio ou retirar gratuitamente em
              nosso balcão expresso. Pagamento via PIX, cartões ou dinheiro combinado direto com a
              loja.
            </p>
            <div className="pt-2 space-y-2 text-sm text-stone-700">
              <div className="flex items-start gap-2.5">
                <Store className="w-4 h-4 text-[#1E6B52] shrink-0 mt-0.5" />
                <span>
                  <strong>Retirada:</strong> {settings.address} ({settings.cityState})
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#1E6B52] shrink-0 mt-0.5" />
                <span>
                  <strong>Horários:</strong> {settings.openingHours}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-[#FAF9F6] border border-stone-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#14261C]">
                Bairros atendidos e taxas
              </h3>
              {settings.freeShippingThreshold > 0 && (
                <span className="text-xs font-medium text-[#1E6B52] tabular-nums">
                  Grátis acima de {formatBRL(settings.freeShippingThreshold)}
                </span>
              )}
            </div>
            <div className="divide-y divide-stone-200 text-sm">
              {settings.deliveryNeighborhoods.map((n) => (
                <div key={n.name} className="py-2 flex items-center justify-between gap-4">
                  <span className="text-stone-700">
                    {n.name} <span className="text-xs text-stone-400">· {n.estimatedTime}</span>
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#14261C] tabular-nums">
                    {formatBRL(n.fee)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto bg-[#14261C] text-[#FAF9F6] border-t border-stone-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-3">
            <h3 className="font-serif text-xl font-semibold">{settings.storeName}</h3>
            <p className="text-sm text-stone-300 leading-relaxed">{settings.tagline}</p>
            <div className="flex items-center gap-3 pt-1">
              {settings.instagramUrl && (
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-stone-300 hover:text-white inline-flex items-center gap-1.5"
                >
                  <Instagram className="w-4 h-4" />
                  <span>Instagram</span>
                </a>
              )}
              <a
                href={directWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-stone-300 hover:text-white inline-flex items-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>

          <div className="space-y-2 text-sm text-stone-300">
            <h4 className="font-semibold text-white">Endereço e Horários</h4>
            <p className="flex items-start gap-2">
              <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-[#6EE7B7]" />
              <span>
                {settings.address} — {settings.cityState}
              </span>
            </p>
            <p className="flex items-start gap-2">
              <Clock className="w-4 h-4 shrink-0 mt-0.5 text-[#6EE7B7]" />
              <span>{settings.openingHours}</span>
            </p>
          </div>

          <div className="space-y-2 text-sm text-stone-300">
            <h4 className="font-semibold text-white">Atendimento</h4>
            <p className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-[#6EE7B7]" />
              <span>{settings.phone}</span>
            </p>
            <p>{settings.email}</p>
            <button
              type="button"
              onClick={() => setLgpdOpen(true)}
              className="text-xs text-stone-300 hover:text-white underline underline-offset-4 inline-flex items-center gap-1.5 pt-1 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Privacidade e LGPD</span>
            </button>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-stone-400">
          © {new Date().getFullYear()} {settings.storeName}. Todos os direitos reservados.
        </div>
      </footer>

      {/* Compact Floating WhatsApp Button */}
      <a
        href={directWaUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Atendimento rápido pelo WhatsApp"
        className="fixed bottom-5 right-5 z-30 h-12 px-4 bg-[#1E6B52] hover:bg-[#16523E] text-white rounded-full shadow-lg inline-flex items-center gap-2 text-xs font-semibold transition-transform hover:scale-105"
      >
        <MessageCircle className="w-5 h-5" />
        <span className="hidden sm:inline">WhatsApp</span>
      </a>

      <ProductDetailModal product={detailProduct} onClose={() => setDetailProduct(null)} />

      {lgpdOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-semibold text-[#14261C]">
                Política de Privacidade (LGPD)
              </h3>
              <button
                type="button"
                onClick={() => setLgpdOpen(false)}
                className="p-1.5 text-stone-500 hover:text-stone-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-stone-600 leading-relaxed">
              Em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018), os dados
              pessoais informados no checkout (nome, telefone, e-mail e endereço) são utilizados
              exclusivamente para processamento, entrega ou retirada do seu pedido e comunicação via
              WhatsApp com a equipe da {settings.storeName}. Não armazenamos dados de cartão nem
              compartilhamos suas informações com terceiros não essenciais à entrega. Para exclusão
              ou atualização de dados, entre em contato pelo e-mail {settings.email}.
            </p>
            <button
              type="button"
              onClick={() => setLgpdOpen(false)}
              className="w-full py-2.5 bg-[#14261C] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
