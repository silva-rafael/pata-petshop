import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { recordStockMovement } from '../../lib/firestoreService';
import { formatDateTimeBR } from '../../lib/formatters';
import { StockMovement } from '../../types/petshop';

interface AdminInventoryProps {
  movements: StockMovement[];
}

export const AdminInventory: React.FC<AdminInventoryProps> = ({ movements }) => {
  const { user } = useAuth();
  const { products, settings, logAdminAction } = useStore();

  const [productId, setProductId] = useState(products[0]?.id || '');
  const [movType, setMovType] = useState<'in' | 'out' | 'adjustment'>('in');
  const [quantity, setQuantity] = useState('10');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  const lowStock = useMemo(
    () => products.filter((p) => p.stock <= p.minStock).sort((a, b) => a.stock - b.stock),
    [products]
  );

  const topSelling = useMemo(
    () => [...products].sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0)).slice(0, 6),
    [products]
  );

  const handleMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.email) return;

    const targetId = productId || products[0]?.id;
    const prod = products.find((p) => p.id === targetId);
    const qty = Math.max(0, Math.floor(Number(quantity)));
    if (!prod || !reason.trim()) return;

    setSaving(true);
    setFeedback('');
    try {
      await recordStockMovement({
        productId: prod.id,
        productName: prod.name,
        sku: prod.sku,
        movType,
        quantity: qty,
        reason: reason.trim(),
        actorEmail: user.email.toLowerCase(),
      });

      await logAdminAction(
        'Movimentação de estoque',
        'product',
        prod.id,
        `${movType.toUpperCase()} (${qty} un.) — ${reason.trim()}`
      );
      setReason('');
      setFeedback('Movimentação registrada e estoque atualizado.');
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Não foi possível registrar a movimentação.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#14261C]">Gestão de estoque</h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Política automática ativa:{' '}
            <strong>
              {settings.stockPolicy === 'on_confirm'
                ? 'Baixa ao confirmar pedido'
                : 'Baixa ao confirmar pagamento'}
            </strong>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Movement Form */}
        <form
          onSubmit={handleMovement}
          className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-5 space-y-4 h-fit"
        >
          <h2 className="text-sm font-semibold text-[#14261C]">Registrar entrada ou saída</h2>
          {feedback && (
            <div className="bg-[#EEF4F1] border border-[#1E6B52]/30 text-[#14261C] text-xs px-3 py-2 rounded-lg">
              {feedback}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">Produto *</label>
            <select
              value={productId || products[0]?.id || ''}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm bg-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (Atual: {p.stock} un.)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Tipo</label>
              <select
                value={movType}
                onChange={(e) => setMovType(e.target.value as 'in' | 'out' | 'adjustment')}
                className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm bg-white"
              >
                <option value="in">Entrada (+)</option>
                <option value="out">Saída (-)</option>
                <option value="adjustment">Definir saldo exato</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Quantidade *</label>
              <input
                type="number"
                min={0}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Motivo / Nota fiscal *
            </label>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex.: Reposição fornecedor NF 4512"
              className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 bg-[#1E6B52] hover:bg-[#16523E] text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            {saving ? 'Registrando...' : 'Confirmar movimentação'}
          </button>
        </form>

        {/* Low Stock & Top Selling */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#14261C]">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Alertas de estoque mínimo ({lowStock.length})</span>
            </div>
            {lowStock.length === 0 ? (
              <p className="text-xs text-stone-500">Todos os produtos estão acima do mínimo.</p>
            ) : (
              <div className="divide-y divide-stone-100 text-xs">
                {lowStock.map((p) => (
                  <div key={p.id} className="py-2 flex items-center justify-between gap-4">
                    <div>
                      <span className="font-semibold text-[#14261C]">{p.name}</span>
                      <span className="text-stone-400 font-mono ml-2">{p.sku}</span>
                    </div>
                    <span className="font-mono font-bold text-rose-700 tabular-nums">
                      {p.stock} / mín. {p.minStock}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#14261C]">Produtos mais vendidos</h2>
            <div className="divide-y divide-stone-100 text-xs">
              {topSelling.map((p) => (
                <div key={p.id} className="py-2 flex items-center justify-between gap-4">
                  <span className="font-medium text-[#14261C] truncate">{p.name}</span>
                  <span className="font-mono text-stone-600 tabular-nums shrink-0">
                    {p.salesCount} vendidos · {p.stock} em estoque
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Movement History */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200 text-sm font-semibold text-[#14261C]">
          Histórico de movimentações
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-stone-200 bg-[#FAF9F6] text-stone-500 uppercase">
                <th className="py-2.5 px-4">Data</th>
                <th className="py-2.5 px-4">Produto</th>
                <th className="py-2.5 px-4">Tipo</th>
                <th className="py-2.5 px-4 text-right">Qtd</th>
                <th className="py-2.5 px-4 text-right">Saldo (Antes → Depois)</th>
                <th className="py-2.5 px-4">Motivo</th>
                <th className="py-2.5 px-4">Responsável</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {movements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-stone-500">
                    Nenhuma movimentação registrada ainda.
                  </td>
                </tr>
              ) : (
                movements.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 px-4 font-mono text-stone-500 whitespace-nowrap">
                      {formatDateTimeBR(m.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#14261C]">{m.productName}</td>
                    <td className="py-2.5 px-4">
                      <span className="inline-flex items-center gap-1 font-medium">
                        {m.type === 'in' || m.type === 'order_reversal' ? (
                          <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" />
                        ) : m.type === 'adjustment' ? (
                          <RefreshCw className="w-3.5 h-3.5 text-sky-600" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5 text-rose-600" />
                        )}
                        {m.type === 'in'
                          ? 'Entrada'
                          : m.type === 'out'
                          ? 'Saída'
                          : m.type === 'adjustment'
                          ? 'Ajuste'
                          : m.type === 'order_deduction'
                          ? 'Baixa pedido'
                          : 'Estorno pedido'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{m.quantity}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {m.previousStock} → {m.newStock}
                    </td>
                    <td className="py-2.5 px-4 text-stone-600">{m.reason}</td>
                    <td className="py-2.5 px-4 text-stone-500 font-mono">{m.actorEmail}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
