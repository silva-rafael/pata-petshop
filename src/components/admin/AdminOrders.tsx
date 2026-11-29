import React, { useMemo, useState } from 'react';
import { CheckCircle2, Eye, MessageCircle, Search, X, XCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { updateOrderWithStockTransaction } from '../../lib/firestoreService';
import {
  buildWhatsAppUrl,
  formatBRL,
  formatDateTimeBR,
  toDate,
} from '../../lib/formatters';
import {
  Order,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_STYLES,
  OrderStatus,
  PAYMENT_METHOD_LABELS,
  PaymentStatus,
} from '../../types/petshop';

interface AdminOrdersProps {
  orders: Order[];
  initialStatusFilter?: OrderStatus | 'all';
}

const ALL_STATUSES: OrderStatus[] = [
  'awaiting_confirmation',
  'confirmed',
  'awaiting_payment',
  'preparing',
  'ready_for_pickup',
  'out_for_delivery',
  'completed',
  'cancelled',
];

export const AdminOrders: React.FC<AdminOrdersProps> = ({
  orders,
  initialStatusFilter = 'all',
}) => {
  const { user, staffProfile } = useAuth();
  const { settings, logAdminAction } = useStore();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>(initialStatusFilter);
  const [dateFilter, setDateFilter] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [internalNotesDraft, setInternalNotesDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (dateFilter) {
        const d = toDate(o.createdAt);
        if (!d || d.toISOString().slice(0, 10) !== dateFilter) return false;
      }
      if (q) {
        const hay = `${o.orderNumber} ${o.customerName} ${o.customerPhone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, statusFilter, dateFilter, search]);

  const openDetail = (order: Order) => {
    setSelectedOrder(order);
    setInternalNotesDraft(order.internalNotes || '');
    setFeedback('');
  };

  const handleUpdateOrder = async (
    order: Order,
    nextStatus: OrderStatus,
    nextPaymentStatus: PaymentStatus,
    noteText: string
  ) => {
    if (!user?.email) return;
    setSaving(true);
    setFeedback('');

    const actorEmail = user.email.toLowerCase();
    const actorName = staffProfile?.name || user.displayName || 'Equipe';
    const nowIso = new Date().toISOString();

    try {
      await updateOrderWithStockTransaction({
        orderId: order.id,
        nextStatus,
        nextPaymentStatus,
        internalNotes: internalNotesDraft,
        noteText,
        actorName,
        actorEmail,
        stockPolicy: settings.stockPolicy,
      });

      await logAdminAction(
        'Atualização de pedido',
        'order',
        order.id,
        `Pedido Nº ${order.orderNumber}: status="${ORDER_STATUS_LABELS[nextStatus]}", pagamento="${nextPaymentStatus === 'paid' ? 'Pago' : 'Pendente'}".`
      );

      setSelectedOrder((prev) =>
        prev && prev.id === order.id
          ? {
              ...prev,
              status: nextStatus,
              paymentStatus: nextPaymentStatus,
              internalNotes: internalNotesDraft.trim(),
              statusHistory: [
                ...prev.statusHistory,
                {
                  status: nextStatus,
                  paymentStatus: nextPaymentStatus,
                  note: noteText,
                  actorName,
                  actorEmail,
                  timestampIso: nowIso,
                },
              ],
            }
          : prev
      );
      setFeedback('Pedido atualizado com sucesso.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-[#14261C]">Gestão de pedidos</h1>
        <p className="text-xs text-stone-500 mt-0.5">
          Acompanhe status, confirme pagamentos manualmente e acione clientes pelo WhatsApp.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por número do pedido, cliente ou telefone..."
            className="w-full h-10 pl-9 pr-3 border border-stone-200 rounded-lg text-sm focus:outline-none focus:border-[#1E6B52]"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as OrderStatus | 'all')}
          className="h-10 px-3 border border-stone-200 rounded-lg text-sm bg-white focus:outline-none focus:border-[#1E6B52]"
        >
          <option value="all">Todos os status</option>
          {ALL_STATUSES.map((st) => (
            <option key={st} value={st}>
              {ORDER_STATUS_LABELS[st]}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          aria-label="Filtrar por data"
          className="h-10 px-3 border border-stone-200 rounded-lg text-sm bg-white focus:outline-none focus:border-[#1E6B52]"
        />
      </div>

      {/* Orders Table */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-200 bg-[#FAF9F6] text-[11px] font-semibold text-stone-500 uppercase tracking-wide">
                <th className="py-3 px-4">Pedido</th>
                <th className="py-3 px-4">Cliente</th>
                <th className="py-3 px-4">Data</th>
                <th className="py-3 px-4">Recebimento</th>
                <th className="py-3 px-4">Pagamento</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-stone-500">
                    Nenhum pedido encontrado com os filtros selecionados.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const waUrl = buildWhatsAppUrl(
                    order.customerPhone,
                    `Olá, ${order.customerName}! Sobre seu pedido Nº ${order.orderNumber} na ${settings.storeName}: `
                  );
                  return (
                    <tr key={order.id} className="hover:bg-stone-50/70">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#14261C] tabular-nums">
                        #{order.orderNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#14261C]">{order.customerName}</div>
                        <div className="text-xs text-stone-500 font-mono">{order.customerPhone}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-600 tabular-nums whitespace-nowrap">
                        {formatDateTimeBR(order.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-700">
                        {order.deliveryMethod === 'delivery' ? 'Entrega' : 'Retirada'}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="text-stone-700">
                          {PAYMENT_METHOD_LABELS[order.paymentMethod].split(' ')[0]}
                        </div>
                        <span
                          className={`text-[11px] font-semibold ${
                            order.paymentStatus === 'paid' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {order.paymentStatus === 'paid' ? 'Pago' : 'Pendente'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block text-[11px] font-semibold px-2.5 py-1 rounded-md border whitespace-nowrap ${
                            ORDER_STATUS_STYLES[order.status]
                          }`}
                        >
                          {ORDER_STATUS_LABELS[order.status]}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-[#14261C] tabular-nums whitespace-nowrap">
                        {formatBRL(order.total)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openDetail(order)}
                            className="px-2.5 py-1.5 text-xs font-medium border border-stone-200 rounded-lg hover:bg-stone-100 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Gerenciar</span>
                          </button>
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Abrir conversa no WhatsApp"
                            className="p-1.5 text-[#1E6B52] border border-[#1E6B52]/30 rounded-lg hover:bg-[#EEF4F1]"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Management Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <p className="text-xs font-mono text-stone-500">
                  PEDIDO Nº {selectedOrder.orderNumber} · {formatDateTimeBR(selectedOrder.createdAt)}
                </p>
                <h2 className="font-serif text-xl font-semibold text-[#14261C]">
                  {selectedOrder.customerName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-2 text-stone-500 hover:text-stone-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {feedback && (
                <div className="bg-[#EEF4F1] border border-[#1E6B52]/30 text-[#14261C] text-xs font-medium px-4 py-2.5 rounded-lg">
                  {feedback}
                </div>
              )}

              {/* Quick Actions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-stone-200 rounded-xl p-4 space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                    Status do pedido
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {ALL_STATUSES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          handleUpdateOrder(
                            selectedOrder,
                            st,
                            selectedOrder.paymentStatus,
                            `Status alterado para ${ORDER_STATUS_LABELS[st]}`
                          )
                        }
                        className={`px-2.5 py-2 text-xs font-medium rounded-lg border text-left transition-colors cursor-pointer ${
                          selectedOrder.status === st
                            ? 'bg-[#14261C] text-white border-[#14261C]'
                            : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                        }`}
                      >
                        {ORDER_STATUS_LABELS[st]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border border-stone-200 rounded-xl p-4 space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                    Confirmação financeira e contato
                  </h3>
                  <p className="text-xs text-stone-600">
                    Forma escolhida:{' '}
                    <strong>{PAYMENT_METHOD_LABELS[selectedOrder.paymentMethod]}</strong>
                    {selectedOrder.paymentMethod === 'cash' &&
                      (selectedOrder.needsChange
                        ? ` (Troco para ${formatBRL(selectedOrder.changeFor)})`
                        : ' (Sem troco)')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        handleUpdateOrder(
                          selectedOrder,
                          selectedOrder.status,
                          'paid',
                          'Pagamento confirmado manualmente.'
                        )
                      }
                      className={`px-3 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 border cursor-pointer ${
                        selectedOrder.paymentStatus === 'paid'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Confirmar pagamento</span>
                    </button>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        handleUpdateOrder(
                          selectedOrder,
                          selectedOrder.status,
                          'pending',
                          'Pagamento marcado como pendente.'
                        )
                      }
                      className={`px-3 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 border cursor-pointer ${
                        selectedOrder.paymentStatus === 'pending'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-amber-700 border-amber-300 hover:bg-amber-50'
                      }`}
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Pagamento pendente</span>
                    </button>
                  </div>

                  <a
                    href={buildWhatsAppUrl(
                      selectedOrder.customerPhone,
                      `Olá, ${selectedOrder.customerName}! Aqui é da ${settings.storeName}. Sobre o seu pedido Nº ${selectedOrder.orderNumber} (${ORDER_STATUS_LABELS[selectedOrder.status]}): `
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full mt-2 py-2.5 px-4 bg-[#1E6B52] hover:bg-[#16523E] text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Conversar com cliente no WhatsApp</span>
                  </a>
                </div>
              </div>

              {/* Delivery / Address */}
              <div className="bg-[#FAF9F6] border border-stone-200 rounded-xl p-4 text-xs space-y-1">
                <p>
                  <strong>Recebimento:</strong>{' '}
                  {selectedOrder.deliveryMethod === 'delivery'
                    ? 'Entrega em domicílio'
                    : 'Retirada na loja'}
                </p>
                {selectedOrder.deliveryMethod === 'delivery' && selectedOrder.address && (
                  <p>
                    <strong>Endereço:</strong> {selectedOrder.address.street},{' '}
                    {selectedOrder.address.number}{' '}
                    {selectedOrder.address.complement ? `- ${selectedOrder.address.complement} ` : ''}
                    · {selectedOrder.address.neighborhood} · CEP {selectedOrder.address.cep}
                    {selectedOrder.address.reference
                      ? ` (Ref: ${selectedOrder.address.reference})`
                      : ''}
                  </p>
                )}
                {selectedOrder.notes && (
                  <p>
                    <strong>Observação do cliente:</strong> {selectedOrder.notes}
                  </p>
                )}
              </div>

              {/* Items */}
              <div className="border border-stone-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F6] border-b border-stone-200 text-stone-500">
                    <tr>
                      <th className="py-2.5 px-4">Produto</th>
                      <th className="py-2.5 px-4">Qtd</th>
                      <th className="py-2.5 px-4 text-right">Unitário</th>
                      <th className="py-2.5 px-4 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {selectedOrder.items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-[#14261C]">{it.name}</div>
                          <div className="text-stone-500 font-mono">
                            {it.variantLabel} · {it.sku}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 tabular-nums">{it.quantity}x</td>
                        <td className="py-2.5 px-4 text-right tabular-nums">
                          {formatBRL(it.unitPrice)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-semibold tabular-nums">
                          {formatBRL(it.lineTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-[#FAF9F6] border-t border-stone-200 font-semibold">
                    <tr>
                      <td colSpan={3} className="py-2 px-4 text-right text-stone-600">
                        Subtotal
                      </td>
                      <td className="py-2 px-4 text-right tabular-nums">
                        {formatBRL(selectedOrder.subtotal)}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={3} className="py-2 px-4 text-right text-stone-600">
                        Taxa de entrega
                      </td>
                      <td className="py-2 px-4 text-right tabular-nums">
                        {formatBRL(selectedOrder.deliveryFee)}
                      </td>
                    </tr>
                    <tr className="text-sm text-[#14261C]">
                      <td colSpan={3} className="py-2.5 px-4 text-right">
                        Total do pedido
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums">
                        {formatBRL(selectedOrder.total)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Internal Notes */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-stone-700">
                  Observações internas da equipe
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={internalNotesDraft}
                    onChange={(e) => setInternalNotesDraft(e.target.value)}
                    placeholder="Anote detalhes de separação, entregador ou pagamento..."
                    className="flex-1 h-10 px-3 border border-stone-300 rounded-lg text-sm"
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      handleUpdateOrder(
                        selectedOrder,
                        selectedOrder.status,
                        selectedOrder.paymentStatus,
                        'Observação interna atualizada.'
                      )
                    }
                    className="px-4 h-10 bg-[#14261C] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Salvar nota
                  </button>
                </div>
              </div>

              {/* Status History */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Histórico de alterações
                </h3>
                <div className="border border-stone-200 rounded-xl divide-y divide-stone-100 text-xs">
                  {(selectedOrder.statusHistory || [])
                    .slice()
                    .reverse()
                    .map((h, i) => (
                      <div key={i} className="px-4 py-2.5 flex items-center justify-between gap-4">
                        <div>
                          <span className="font-semibold text-[#14261C]">
                            {ORDER_STATUS_LABELS[h.status]}
                          </span>{' '}
                          <span className="text-stone-500">· {h.note}</span>
                        </div>
                        <div className="text-stone-400 font-mono shrink-0 text-right">
                          {h.actorName} · {formatDateTimeBR(h.timestampIso)}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
