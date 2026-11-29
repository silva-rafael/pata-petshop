import React, { useState } from 'react';
import { Edit3, Plus, Trash2, Upload, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import {
  deleteProductById,
  saveBrand,
  saveCategory,
  saveProduct,
} from '../../lib/firestoreService';
import { formatBRL, slugify } from '../../lib/formatters';
import { Product, ProductVariant } from '../../types/petshop';
import { ProductMedia } from '../ProductMedia';

type ProductSubTab = 'products' | 'categories' | 'brands';

export const AdminProducts: React.FC = () => {
  const { isAdmin, getIdToken } = useAuth();
  const { categories, brands, products, logAdminAction } = useStore();
  const [subTab, setSubTab] = useState<ProductSubTab>('products');
  const [search, setSearch] = useState('');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);

  // Product form states
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [promoPrice, setPromoPrice] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [stock, setStock] = useState('0');
  const [minStock, setMinStock] = useState('5');
  const [images, setImages] = useState<string[]>([]);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [active, setActive] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [bestSeller, setBestSeller] = useState(false);
  const [newArrival, setNewArrival] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Category & Brand quick add states
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [brandName, setBrandName] = useState('');

  const openNewProduct = () => {
    setEditingProduct(null);
    setSku(`PN-${Math.floor(100 + Math.random() * 900)}`);
    setName('');
    setDescription('');
    setPrice('');
    setPromoPrice('');
    setCategoryId(categories[0]?.id || '');
    setBrandId(brands[0]?.id || '');
    setStock('10');
    setMinStock('5');
    setImages([]);
    setNewImageUrl('');
    setVariants([{ id: `var-${Date.now()}`, label: 'Padrão', priceDelta: 0, stock: 10, skuSuffix: '' }]);
    setActive(true);
    setFeatured(false);
    setBestSeller(false);
    setNewArrival(true);
    setErrorMsg('');
    setIsProductModalOpen(true);
  };

  const openEditProduct = (prod: Product) => {
    setEditingProduct(prod);
    setSku(prod.sku);
    setName(prod.name);
    setDescription(prod.description);
    setPrice(String(prod.price));
    setPromoPrice(prod.promoPrice ? String(prod.promoPrice) : '');
    setCategoryId(prod.categoryId);
    setBrandId(prod.brandId);
    setStock(String(prod.stock));
    setMinStock(String(prod.minStock));
    setImages(prod.images || []);
    setNewImageUrl('');
    setVariants(prod.variants || []);
    setActive(prod.active);
    setFeatured(prod.featured);
    setBestSeller(prod.bestSeller);
    setNewArrival(prod.newArrival);
    setErrorMsg('');
    setIsProductModalOpen(true);
  };

  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (images.length >= 8) {
      setErrorMsg('Máximo de 8 imagens por produto.');
      return;
    }

    setUploadingImg(true);
    setErrorMsg('');
    try {
      const token = await getIdToken();
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const resp = await fetch('/api/uploads', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type,
          dataBase64: base64,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.error || 'Erro ao enviar imagem.');
      } else if (data.url) {
        setImages((prev) => [...prev, data.url]);
      }
    } catch {
      setErrorMsg('Falha no upload da imagem.');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const numPrice = Number(price.replace(',', '.'));
    const numPromo = promoPrice.trim() ? Number(promoPrice.replace(',', '.')) : null;
    const numStock = Math.max(0, Math.floor(Number(stock)));
    const numMinStock = Math.max(0, Math.floor(Number(minStock)));

    if (!name.trim() || !sku.trim() || Number.isNaN(numPrice) || numPrice <= 0) {
      setErrorMsg('Preencha SKU, nome e preço válido maior que zero.');
      return;
    }
    if (numPromo !== null && (Number.isNaN(numPromo) || numPromo <= 0 || numPromo >= numPrice)) {
      setErrorMsg('O preço promocional deve ser maior que zero e menor que o preço original.');
      return;
    }

    const cat = categories.find((c) => c.id === categoryId) || categories[0];
    const br = brands.find((b) => b.id === brandId) || brands[0];
    if (!cat || !br) {
      setErrorMsg('Selecione uma categoria e uma marca válidas.');
      return;
    }

    const productId =
      editingProduct?.id || `prod_${slugify(name).slice(0, 28)}_${Date.now().toString(36)}`;

    setSaving(true);
    try {
      const payload: Omit<Product, 'id'> = {
        sku: sku.trim(),
        name: name.trim(),
        description: description.trim() || name.trim(),
        price: Math.round(numPrice * 100) / 100,
        promoPrice: numPromo !== null ? Math.round(numPromo * 100) / 100 : null,
        categoryId: cat.id,
        categoryName: cat.name,
        brandId: br.id,
        brandName: br.name,
        images: images.slice(0, 8),
        stock: numStock,
        minStock: numMinStock,
        active,
        featured,
        bestSeller,
        newArrival,
        variants: variants.slice(0, 12).map((v) => ({
          id: v.id || `var_${Math.random().toString(36).slice(2, 7)}`,
          label: v.label.trim() || 'Padrão',
          priceDelta: Number(v.priceDelta || 0),
          stock: Math.max(0, Math.floor(Number(v.stock || 0))),
          skuSuffix: (v.skuSuffix || '').trim(),
        })),
        salesCount: editingProduct?.salesCount || 0,
        createdAt: editingProduct?.createdAt,
      };

      await saveProduct(productId, payload);
      await logAdminAction(
        editingProduct ? 'Edição de produto' : 'Cadastro de produto',
        'product',
        productId,
        `${payload.name} (${payload.sku}) — ${formatBRL(payload.price)}`
      );
      setIsProductModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar produto.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (prod: Product) => {
    if (!isAdmin) return;
    await deleteProductById(prod.id);
    await logAdminAction('Exclusão de produto', 'product', prod.id, `Excluído: ${prod.name}`);
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    const id = `cat-${slugify(catName)}-${Date.now().toString(36).slice(-4)}`;
    await saveCategory(id, {
      name: catName.trim(),
      slug: slugify(catName),
      description: catDesc.trim(),
      displayOrder: categories.length + 1,
      active: true,
    });
    await logAdminAction('Cadastro de categoria', 'category', id, catName.trim());
    setCatName('');
    setCatDesc('');
  };

  const handleAddBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandName.trim()) return;
    const id = `brand-${slugify(brandName)}-${Date.now().toString(36).slice(-4)}`;
    await saveBrand(id, {
      name: brandName.trim(),
      slug: slugify(brandName),
      active: true,
    });
    await logAdminAction('Cadastro de marca', 'brand', id, brandName.trim());
    setBrandName('');
  };

  const filteredProducts = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${p.name} ${p.sku} ${p.categoryName} ${p.brandName}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#14261C]">
            Produtos, categorias e marcas
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Gerencie preços, promoções, fotos, variações e visibilidade na vitrine.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex p-1 bg-stone-200/70 rounded-xl">
            {(
              [
                { id: 'products', label: 'Produtos' },
                { id: 'categories', label: 'Categorias' },
                { id: 'brands', label: 'Marcas' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                  subTab === t.id ? 'bg-white text-[#14261C] shadow-xs' : 'text-stone-600'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {subTab === 'products' && (
            <button
              type="button"
              onClick={openNewProduct}
              className="px-4 py-2 bg-[#1E6B52] hover:bg-[#16523E] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Novo produto</span>
            </button>
          )}
        </div>
      </div>

      {subTab === 'products' && (
        <>
          <div className="bg-white border border-stone-200 rounded-xl p-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar produto por nome, SKU, marca ou categoria..."
              className="w-full h-10 px-3 border border-stone-200 rounded-lg text-sm focus:outline-none focus:border-[#1E6B52]"
            />
          </div>

          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 bg-[#FAF9F6] text-[11px] font-semibold text-stone-500 uppercase">
                    <th className="py-3 px-4">Produto</th>
                    <th className="py-3 px-4">SKU</th>
                    <th className="py-3 px-4">Categoria / Marca</th>
                    <th className="py-3 px-4 text-right">Preço</th>
                    <th className="py-3 px-4 text-right">Estoque</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-sm">
                  {filteredProducts.map((prod) => (
                    <tr key={prod.id} className="hover:bg-stone-50/70">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#F3F2ED] shrink-0">
                            <ProductMedia
                              src={prod.images[0]}
                              alt={prod.name}
                              categoryName={prod.categoryName}
                            />
                          </div>
                          <div>
                            <div className="font-semibold text-[#14261C] line-clamp-1">
                              {prod.name}
                            </div>
                            <div className="text-[11px] text-stone-500">
                              {prod.variants.length} variação(ões)
                              {prod.featured ? ' · Destaque' : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-stone-600">{prod.sku}</td>
                      <td className="py-3 px-4 text-xs text-stone-600">
                        <div>{prod.categoryName}</div>
                        <div className="text-stone-400">{prod.brandName}</div>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        {prod.promoPrice ? (
                          <div>
                            <span className="font-bold text-[#1E6B52]">
                              {formatBRL(prod.promoPrice)}
                            </span>
                            <div className="text-[11px] text-stone-400 line-through">
                              {formatBRL(prod.price)}
                            </div>
                          </div>
                        ) : (
                          <span className="font-semibold text-[#14261C]">
                            {formatBRL(prod.price)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                        <span
                          className={
                            prod.stock <= prod.minStock
                              ? 'text-rose-700 font-bold'
                              : 'text-stone-700'
                          }
                        >
                          {prod.stock} un.
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span
                          className={
                            prod.active ? 'text-emerald-700 font-semibold' : 'text-stone-400'
                          }
                        >
                          {prod.active ? 'Ativo' : 'Inativo'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditProduct(prod)}
                            className="p-1.5 border border-stone-200 rounded-lg hover:bg-stone-100 text-stone-700 cursor-pointer"
                            title="Editar produto"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(prod)}
                              className="p-1.5 border border-stone-200 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"
                              title="Excluir produto"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {subTab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleAddCategory}
            className="bg-white border border-stone-200 rounded-xl p-5 space-y-4 h-fit"
          >
            <h2 className="text-sm font-semibold text-[#14261C]">Nova categoria</h2>
            <div>
              <label className="block text-xs text-stone-600 mb-1">Nome da categoria *</label>
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Ex.: Suplementos Naturais"
                className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-stone-600 mb-1">Descrição curta</label>
              <input
                type="text"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Resumo exibido no catálogo"
                className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 bg-[#1E6B52] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Cadastrar categoria
            </button>
          </form>

          <div className="lg:col-span-2 bg-white border border-stone-200 rounded-xl divide-y divide-stone-100">
            {categories.map((c) => (
              <div key={c.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-[#14261C]">{c.name}</div>
                  <div className="text-xs text-stone-500">{c.description || c.slug}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const { id, ...rest } = c;
                    await saveCategory(id, { ...rest, active: !c.active });
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                    c.active
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-stone-200 bg-stone-100 text-stone-500'
                  }`}
                >
                  {c.active ? 'Ativa' : 'Inativa'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'brands' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleAddBrand}
            className="bg-white border border-stone-200 rounded-xl p-5 space-y-4 h-fit"
          >
            <h2 className="text-sm font-semibold text-[#14261C]">Nova marca</h2>
            <div>
              <label className="block text-xs text-stone-600 mb-1">Nome da marca *</label>
              <input
                type="text"
                required
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="Ex.: Royal Canin"
                className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 bg-[#1E6B52] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Cadastrar marca
            </button>
          </form>

          <div className="lg:col-span-2 bg-white border border-stone-200 rounded-xl divide-y divide-stone-100">
            {brands.map((b) => (
              <div key={b.id} className="p-4 flex items-center justify-between gap-4">
                <div className="text-sm font-semibold text-[#14261C]">{b.name}</div>
                <button
                  type="button"
                  onClick={async () => {
                    const { id, ...rest } = b;
                    await saveBrand(id, { ...rest, active: !b.active });
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                    b.active
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-stone-200 bg-stone-100 text-stone-500'
                  }`}
                >
                  {b.active ? 'Ativa' : 'Inativa'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Product Form Modal */}
      {isProductModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <h2 className="font-serif text-xl font-semibold text-[#14261C]">
                {editingProduct ? 'Editar produto' : 'Cadastrar novo produto'}
              </h2>
              <button
                type="button"
                onClick={() => setIsProductModalOpen(false)}
                className="p-2 text-stone-500 hover:text-stone-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 space-y-5">
              {errorMsg && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs px-4 py-3 rounded-lg">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Nome do produto *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Código / SKU *
                  </label>
                  <input
                    type="text"
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Descrição detalhada *
                </label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Preço (R$) *
                  </label>
                  <input
                    type="text"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="149.90"
                    className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Preço promocional
                  </label>
                  <input
                    type="text"
                    value={promoPrice}
                    onChange={(e) => setPromoPrice(e.target.value)}
                    placeholder="Opcional"
                    className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Estoque *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Estoque mínimo
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={minStock}
                    onChange={(e) => setMinStock(e.target.value)}
                    className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Categoria *
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Marca *</label>
                  <select
                    value={brandId}
                    onChange={(e) => setBrandId(e.target.value)}
                    className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm bg-white"
                  >
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Images */}
              <div className="space-y-2 border-t border-stone-200 pt-4">
                <label className="block text-xs font-semibold text-stone-700">
                  Fotos do produto ({images.length}/8)
                </label>
                <div className="flex flex-wrap gap-2 items-center">
                  <label className="px-3.5 py-2 border border-stone-300 rounded-lg text-xs font-medium hover:bg-stone-50 inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingImg ? 'Enviando...' : 'Enviar arquivo'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageFileUpload}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={newImageUrl}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    placeholder="Ou cole a URL da imagem..."
                    className="flex-1 min-w-[200px] h-9 px-3 border border-stone-300 rounded-lg text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newImageUrl.trim() && images.length < 8) {
                        setImages((prev) => [...prev, newImageUrl.trim()]);
                        setNewImageUrl('');
                      }
                    }}
                    className="px-3 h-9 bg-stone-800 text-white text-xs font-medium rounded-lg cursor-pointer"
                  >
                    Adicionar URL
                  </button>
                </div>

                {images.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {images.map((url, idx) => (
                      <div
                        key={idx}
                        className="relative w-16 h-16 rounded-lg overflow-hidden border border-stone-200"
                      >
                        <img src={url} alt="" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-0.5 right-0.5 bg-black/70 text-white rounded-full p-0.5 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Variants */}
              <div className="space-y-2 border-t border-stone-200 pt-4">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-stone-700">
                    Variações (tamanho, peso, sabor ou modelo)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setVariants((prev) => [
                        ...prev,
                        {
                          id: `var-${Date.now()}`,
                          label: '',
                          priceDelta: 0,
                          stock: Number(stock || 0),
                          skuSuffix: '',
                        },
                      ])
                    }
                    className="text-xs font-semibold text-[#1E6B52] hover:underline cursor-pointer"
                  >
                    + Adicionar variação
                  </button>
                </div>
                <div className="space-y-2">
                  {variants.map((v, idx) => (
                    <div key={v.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={v.label}
                        onChange={(e) => {
                          const next = [...variants];
                          next[idx] = { ...v, label: e.target.value };
                          setVariants(next);
                        }}
                        placeholder="Ex.: 15 kg ou Sabor Carne"
                        className="col-span-5 h-9 px-2.5 border border-stone-300 rounded-lg text-xs"
                      />
                      <input
                        type="number"
                        step="0.01"
                        value={v.priceDelta}
                        onChange={(e) => {
                          const next = [...variants];
                          next[idx] = { ...v, priceDelta: Number(e.target.value) };
                          setVariants(next);
                        }}
                        placeholder="Ajuste R$"
                        title="Diferença de preço em R$"
                        className="col-span-3 h-9 px-2.5 border border-stone-300 rounded-lg text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        value={v.stock}
                        onChange={(e) => {
                          const next = [...variants];
                          next[idx] = { ...v, stock: Number(e.target.value) };
                          setVariants(next);
                        }}
                        placeholder="Estoque"
                        className="col-span-3 h-9 px-2.5 border border-stone-300 rounded-lg text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 text-rose-600 flex justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Flags */}
              <div className="flex flex-wrap gap-5 pt-2 border-t border-stone-200 text-xs font-medium text-stone-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="accent-[#1E6B52]"
                  />
                  <span>Produto ativo na vitrine</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={featured}
                    onChange={(e) => setFeatured(e.target.checked)}
                    className="accent-[#1E6B52]"
                  />
                  <span>Destacar na página inicial</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bestSeller}
                    onChange={(e) => setBestSeller(e.target.checked)}
                    className="accent-[#1E6B52]"
                  />
                  <span>Mais vendido</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newArrival}
                    onChange={(e) => setNewArrival(e.target.checked)}
                    className="accent-[#1E6B52]"
                  />
                  <span>Lançamento</span>
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="px-4 py-2.5 border border-stone-300 rounded-lg text-xs font-semibold text-stone-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 bg-[#1E6B52] hover:bg-[#16523E] text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {saving ? 'Salvando...' : 'Salvar produto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
