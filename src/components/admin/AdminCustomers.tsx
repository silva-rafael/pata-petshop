import React, { useMemo, useState } from 'react';
import { Eye, MessageCircle, Plus, RefreshCw, Search, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { saveCustomer, syncCustomersBatch } from '../../lib/firestoreService';
import { buildWhatsAppUrl, formatBRL, formatDateTimeBR, formatPhoneMask, toDate } from '../../lib/formatters';
import { Customer, Order, ORDER_STATUS_LABELS } from '../../types/petshop';

interface AdminCustomersProps {
  customers: Customer[];
  orders: Order[];
}

export const AdminCustomers: React.FC<AdminCustomersProps> = ({ customers, orders }) => {
  const { settings, logAdminAction } = useStore();
  const [search, setSearch] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [historyCustomer, setHistoryCustomer] = useState<Customer | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [street, setStreet] = useState('');
  const [number, setNumber] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [cep, setCep] = useState('');
  const [notes, setNotes] = useState('');

  // Merge stored customers with aggregated stats from live orders
  const mergedCustomers = useMemo(() => {
    const map = new Map<string, Customer>();
    for (const c of customers) {
      map.set(c.id, { ...c });
    }
    for (const o of orders) {
      if (o.status === 'cancelled') continue;
      const phoneKey = `cust_${o.customerPhone.replace(/\D/g, '') || o.id}`;
      const existing = map.get(phoneKey);
      const orderDate = toDate(o.createdAt)?.toISOString() || '';
      if (!existing) {
        map.set(phoneKey, {
          id: phoneKey,
          name: o.customerName,
          phone: o.customerPhone,
          email: o.customerEmail || '',
          address: o.address || null,
          totalOrders: 1,
          totalSpent: Number(o.total || 0),
          lastOrderAt: orderDate,
          notes: '',
        });
      }
    }
    return Array.from(map.values()).filter((c) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return `${c.name} ${c.phone} ${c.email || ''}`.toLowerCase().includes(q);
    });
  }, [customers, orders, search]);

  const handleSyncFromOrders = async () => {
    setSyncing(true);
    try {
      const count = await syncCustomersBatch(orders);
      await logAdminAction(
        'Sincronização de clientes',
        'customers',
        'batch_sync',
        `${count} cliente(s) consolidado(s) a partir dos pedidos.`
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = phone.replace(/\D/g, '');
    if (!name.trim() || digits.length < 8) return;
    const id = `cust_${digits}`;
    await saveCustomer(id, {
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: street.trim()
        ? {
            cep: cep.trim(),
            street: street.trim(),
            number: number.trim(),
            neighborhood: neighborhood.trim(),
          }
        : null,
      totalOrders: 0,
      totalSpent: 0,
      lastOrderAt: '',
      notes: notes.trim(),
    });
    await logAdminAction('Cadastro de cliente', 'customer', id, name.trim());
    setShowForm(false);
    setName('');
    setPhone('');
    setEmail('');
    setStreet('');
    setNumber('');
    setNeighborhood('');
    setCep('');
    setNotes('');
  };

  const customerOrders = useMemo(() => {
    if (!historyCustomer) return [];
    const targetDigits = historyCustomer.phone.replace(/\D/g, '');
    return orders.filter((o) => o.customerPhone.replace(/\D/g, '') === targetDigits);
  }, [historyCustomer, orders]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#14261C]">Gestão de clientes</h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Base de clientes, histórico de compras e atalho direto para contato no WhatsApp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncFromOrders}
            className="px-3.5 py-2 border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>Sincronizar dos pedidos</span>
          </button>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="px-4 py-2 bg-[#1E6B52] hover:bg-[#16523E] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Novo cliente</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-stone-200 rounded-xl p-3">
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente por nome, telefone ou e-mail..."
            className="w-full h-10 pl-9 pr-3 border border-stone-200 rounded-lg text-sm focus:outline-none focus:border-[#1E6B52]"
          />
        </div>
      </div>

      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-stone-200 bg-[#FAF9F6] text-[11px] font-semibold text-stone-500 uppercase">
                <th className="py-3 px-4">Cliente</th>
                <th className="py-3 px-4">Telefone / WhatsApp</th>
                <th className="py-3 px-4">Endereço principal</th>
                <th className="py-3 px-4 text-right">Pedidos</th>
                <th className="py-3 px-4 text-right">Total comprado</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {mergedCustomers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-stone-500 text-xs">
                    Nenhum cliente cadastrado ou sincronizado ainda.
                  </td>
                </tr>
              ) : (
                mergedCustomers.map((c) => (
                  <tr key={c.id} className="hover:bg-stone-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#14261C]">{c.name}</div>
                      {c.email && <div className="text-xs text-stone-500">{c.email}</div>}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-stone-700">{c.phone}</td>
                    <td className="py-3 px-4 text-xs text-stone-600">
                      {c.address?.street
                        ? `${c.address.street}, ${c.address.number} — ${c.address.neighborhood}`
                        : 'Retirada / Não informado'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                      {c.totalOrders}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-[#14261C] tabular-nums">
                      {formatBRL(c.totalSpent)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setHistoryCustomer(c)}
                          className="px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg hover:bg-stone-100 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Histórico</span>
                        </button>
                        <a
                          href={buildWhatsAppUrl(
                            c.phone,
                            `Olá, ${c.name}! Aqui é da ${settings.storeName}.`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 text-[#1E6B52] border border-[#1E6B52]/30 rounded-lg hover:bg-[#EEF4F1]"
                          title="Chamar no WhatsApp"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Customer Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCustomer}
            className="bg-white border border-stone-200 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-semibold text-[#14261C]">Cadastrar cliente</h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 text-stone-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs text-stone-600 mb-1">Nome completo *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-600 mb-1">Telefone / WhatsApp *</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(formatPhoneMask(e.target.value))}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-600 mb-1">E-mail</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-600 mb-1">CEP</label>
                <input
                  type="text"
                  value={cep}
                  onChange={(e) => setCep(e.target.value)}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-600 mb-1">Bairro</label>
                <input
                  type="text"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-600 mb-1">Rua / Av.</label>
                <input
                  type="text"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-600 mb-1">Número</label>
                <input
                  type="text"
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-stone-600 mb-1">Observações / Pets</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex.: Tutora do Thor (Golden Retriever)"
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 border border-stone-300 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[#1E6B52] text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Salvar cliente
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Customer Order History Modal */}
      {historyCustomer && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#14261C]">
                  Histórico — {historyCustomer.name}
                </h2>
                <p className="text-xs text-stone-500 font-mono">{historyCustomer.phone}</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryCustomer(null)}
                className="p-1.5 text-stone-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {customerOrders.length === 0 ? (
              <p className="text-sm text-stone-500 py-8 text-center">
                Nenhum pedido registrado para este telefone ainda.
              </p>
            ) : (
              <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl">
                {customerOrders.map((o) => (
                  <div key={o.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-mono font-semibold text-[#14261C]">
                        Pedido Nº {o.orderNumber}
                      </div>
                      <div className="text-stone-500">
                        {formatDateTimeBR(o.createdAt)} · {ORDER_STATUS_LABELS[o.status]}
                      </div>
                    </div>
                    <div className="font-semibold text-sm text-[#14261C] tabular-nums">
                      {formatBRL(o.total)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
