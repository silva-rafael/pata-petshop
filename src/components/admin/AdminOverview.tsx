import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, DollarSign, Package, ShoppingCart, Truck } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatBRL, toDate } from '../../lib/formatters';
import { Order, ORDER_STATUS_LABELS, OrderStatus } from '../../types/petshop';

interface AdminOverviewProps {
  orders: Order[];
  onGoToOrders: (statusFilter?: OrderStatus | 'all') => void;
  onGoToInventory: () => void;
}

type PeriodFilter = 'today' | '7d' | '30d' | 'all';

export const AdminOverview: React.FC<AdminOverviewProps> = ({
  orders,
  onGoToOrders,
  onGoToInventory,
}) => {
  const { products } = useStore();
  const [period, setPeriod] = useState<PeriodFilter>('30d');

  const filteredOrders = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const cutoff =
      period === 'today'
        ? startOfToday
        : period === '7d'
        ? now.getTime() - 7 * 86400000
        : period === '30d'
        ? now.getTime() - 30 * 86400000
        : 0;

    return orders.filter((o) => {
      if (cutoff === 0) return true;
      const d = toDate(o.createdAt);
      return d ? d.getTime() >= cutoff : true;
    });
  }, [orders, period]);

  const stats = useMemo(() => {
    const valid = filteredOrders.filter((o) => o.status !== 'cancelled');
    const totalSales = valid.reduce((sum, o) => sum + Number(o.total || 0), 0);
    const paidSales = valid
      .filter((o) => o.paymentStatus === 'paid')
      .reduce((sum, o) => sum + Number(o.total || 0), 0);

    const countByStatus = (st: OrderStatus) =>
      filteredOrders.filter((o) => o.status === st).length;

    const lowStockProducts = products.filter((p) => p.active && p.stock <= p.minStock);

    return {
      totalSales,
      paidSales,
      totalCount: filteredOrders.length,
      awaitingConfirmation: countByStatus('awaiting_confirmation'),
      confirmed: countByStatus('confirmed'),
      awaitingPayment: countByStatus('awaiting_payment'),
      preparing: countByStatus('preparing'),
      readyForPickup: countByStatus('ready_for_pickup'),
      outForDelivery: countByStatus('out_for_delivery'),
      completed: countByStatus('completed'),
      cancelled: countByStatus('cancelled'),
      lowStockProducts,
    };
  }, [filteredOrders, products]);

  // Build daily sales bars for last 7 days
  const dailyChart = useMemo(() => {
    const days: Array<{ label: string; key: string; revenue: number; count: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' }).format(d);
      days.push({ label, key, revenue: 0, count: 0 });
    }
    for (const order of orders) {
      if (order.status === 'cancelled') continue;
      const d = toDate(order.createdAt);
      if (!d) continue;
      const key = d.toISOString().slice(0, 10);
      const bucket = days.find((b) => b.key === key);
      if (bucket) {
        bucket.revenue += Number(order.total || 0);
        bucket.count += 1;
      }
    }
    const maxRev = Math.max(100, ...days.map((d) => d.revenue));
    return { days, maxRev };
  }, [orders]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#14261C]">Visão geral da loja</h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Indicadores operacionais de vendas, pedidos e estoque em tempo real.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-stone-200/70 rounded-xl self-start">
          {(
            [
              { id: 'today', label: 'Hoje' },
              { id: '7d', label: '7 dias' },
              { id: '30d', label: '30 dias' },
              { id: 'all', label: 'Todos' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                period === p.id
                  ? 'bg-white text-[#14261C] shadow-xs'
                  : 'text-stone-600 hover:text-[#14261C]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-stone-500 text-xs font-medium">
            <span>Total de vendas</span>
            <DollarSign className="w-4 h-4 text-[#1E6B52]" />
          </div>
          <div className="text-2xl font-bold text-[#14261C] tabular-nums">
            {formatBRL(stats.totalSales)}
          </div>
          <p className="text-xs text-stone-500 tabular-nums">
            Confirmado pago: {formatBRL(stats.paidSales)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onGoToOrders('all')}
          className="bg-white border border-stone-200 rounded-xl p-5 space-y-2 text-left hover:border-[#1E6B52] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-stone-500 text-xs font-medium">
            <span>Quantidade de pedidos</span>
            <ShoppingCart className="w-4 h-4 text-[#1E6B52]" />
          </div>
          <div className="text-2xl font-bold text-[#14261C] tabular-nums">{stats.totalCount}</div>
          <p className="text-xs text-stone-500 tabular-nums">
            {stats.cancelled} cancelado(s) no período
          </p>
        </button>

        <button
          type="button"
          onClick={() => onGoToOrders('awaiting_confirmation')}
          className="bg-white border border-stone-200 rounded-xl p-5 space-y-2 text-left hover:border-amber-400 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-stone-500 text-xs font-medium">
            <span>Pendentes / Em andamento</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-[#14261C] tabular-nums">
            {stats.awaitingConfirmation + stats.confirmed + stats.awaitingPayment + stats.preparing}
          </div>
          <p className="text-xs text-amber-700 tabular-nums">
            {stats.awaitingConfirmation} aguardando confirmação
          </p>
        </button>

        <button
          type="button"
          onClick={onGoToInventory}
          className="bg-white border border-stone-200 rounded-xl p-5 space-y-2 text-left hover:border-rose-400 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-stone-500 text-xs font-medium">
            <span>Estoque baixo</span>
            <AlertTriangle
              className={`w-4 h-4 ${
                stats.lowStockProducts.length > 0 ? 'text-rose-600' : 'text-[#1E6B52]'
              }`}
            />
          </div>
          <div className="text-2xl font-bold text-[#14261C] tabular-nums">
            {stats.lowStockProducts.length}
          </div>
          <p className="text-xs text-stone-500">
            {stats.lowStockProducts.length > 0
              ? 'Produtos abaixo do mínimo'
              : 'Todos os itens abastecidos'}
          </p>
        </button>
      </div>

      {/* Detailed Status Breakdown */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {(
          [
            { key: 'awaiting_confirmation', count: stats.awaitingConfirmation, icon: Clock },
            { key: 'confirmed', count: stats.confirmed, icon: CheckCircle2 },
            { key: 'awaiting_payment', count: stats.awaitingPayment, icon: DollarSign },
            { key: 'preparing', count: stats.preparing, icon: Package },
            { key: 'ready_for_pickup', count: stats.readyForPickup, icon: Package },
            { key: 'out_for_delivery', count: stats.outForDelivery, icon: Truck },
            { key: 'completed', count: stats.completed, icon: CheckCircle2 },
          ] as const
        ).map(({ key, count }) => (
          <button
            key={key}
            type="button"
            onClick={() => onGoToOrders(key)}
            className="bg-white border border-stone-200 rounded-xl p-3.5 text-left hover:border-[#1E6B52] transition-colors cursor-pointer"
          >
            <div className="text-xl font-bold text-[#14261C] tabular-nums">{count}</div>
            <div className="text-[11px] font-medium text-stone-600 mt-0.5 line-clamp-2">
              {ORDER_STATUS_LABELS[key]}
            </div>
          </button>
        ))}
      </div>

      {/* Revenue Chart + Low Stock Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#14261C]">
                Faturamento dos últimos 7 dias
              </h2>
              <p className="text-xs text-stone-500">Pedidos válidos por dia</p>
            </div>
          </div>

          <div className="h-52 flex items-end justify-between gap-3 pt-6">
            {dailyChart.days.map((day) => {
              const heightPct = Math.max(4, Math.round((day.revenue / dailyChart.maxRev) * 100));
              return (
                <div key={day.key} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-[10px] font-mono text-stone-500 tabular-nums">
                    {day.revenue > 0 ? formatBRL(day.revenue).replace('R$\u00a0', '') : '0'}
                  </span>
                  <div className="w-full max-w-[44px] bg-stone-100 rounded-t-md h-36 flex items-end overflow-hidden">
                    <div
                      className="w-full bg-[#1E6B52] rounded-t-md transition-all duration-300"
                      style={{ height: `${day.revenue > 0 ? heightPct : 3}%` }}
                      title={`${day.label}: ${formatBRL(day.revenue)} (${day.count} pedidos)`}
                    />
                  </div>
                  <span className="text-[11px] font-mono text-stone-600 tabular-nums">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#14261C]">Alertas de estoque mínimo</h2>
            <button
              type="button"
              onClick={onGoToInventory}
              className="text-xs font-medium text-[#1E6B52] hover:underline cursor-pointer"
            >
              Gerenciar estoque
            </button>
          </div>

          {stats.lowStockProducts.length === 0 ? (
            <p className="text-sm text-stone-500 py-8 text-center">
              Nenhum produto abaixo do estoque mínimo no momento.
            </p>
          ) : (
            <div className="divide-y divide-stone-100">
              {stats.lowStockProducts.slice(0, 6).map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#14261C] truncate">{p.name}</p>
                    <p className="text-[11px] font-mono text-stone-500">
                      {p.sku} · Mín: {p.minStock}
                    </p>
                  </div>
                  <span className="text-xs font-mono font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded tabular-nums shrink-0">
                    {p.stock} un.
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
