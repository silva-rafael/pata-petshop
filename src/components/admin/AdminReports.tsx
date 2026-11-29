import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  exportRowsToCsv,
  exportRowsToExcelXml,
  formatBRL,
  formatDateTimeBR,
  toDate,
} from '../../lib/formatters';
import { Order, ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS, PaymentMethod } from '../../types/petshop';

interface AdminReportsProps {
  orders: Order[];
}

export const AdminReports: React.FC<AdminReportsProps> = ({ orders }) => {
  const { products } = useStore();
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const d = toDate(o.createdAt);
      if (!d) return true;
      const isoDay = d.toISOString().slice(0, 10);
      if (dateStart && isoDay < dateStart) return false;
      if (dateEnd && isoDay > dateEnd) return false;
      return true;
    });
  }, [orders, dateStart, dateEnd]);

  const metrics = useMemo(() => {
    const valid = filteredOrders.filter((o) => o.status !== 'cancelled');
    const cancelled = filteredOrders.filter((o) => o.status === 'cancelled');

    const grossRevenue = valid.reduce((s, o) => s + Number(o.total || 0), 0);
    const paidRevenue = valid
      .filter((o) => o.paymentStatus === 'paid')
      .reduce((s, o) => s + Number(o.total || 0), 0);
    const cancelledTotal = cancelled.reduce((s, o) => s + Number(o.total || 0), 0);

    const byPayment: Record<PaymentMethod, { count: number; total: number }> = {
      pix: { count: 0, total: 0 },
      credit_card: { count: 0, total: 0 },
      debit_card: { count: 0, total: 0 },
      cash: { count: 0, total: 0 },
    };

    let deliveryCount = 0;
    let deliveryTotal = 0;
    let pickupCount = 0;
    let pickupTotal = 0;

    const productSales = new Map<
      string,
      { name: string; sku: string; qty: number; revenue: number; category: string }
    >();
    const categoryPerf = new Map<string, { category: string; qty: number; revenue: number }>();

    for (const o of valid) {
      byPayment[o.paymentMethod].count += 1;
      byPayment[o.paymentMethod].total += Number(o.total || 0);

      if (o.deliveryMethod === 'delivery') {
        deliveryCount += 1;
        deliveryTotal += Number(o.total || 0);
      } else {
        pickupCount += 1;
        pickupTotal += Number(o.total || 0);
      }

      for (const it of o.items) {
        const prodMeta = products.find((p) => p.id === it.productId);
        const category = prodMeta?.categoryName || 'Outros';

        const prevProd = productSales.get(it.productId) || {
          name: it.name,
          sku: it.sku,
          qty: 0,
          revenue: 0,
          category,
        };
        prevProd.qty += it.quantity;
        prevProd.revenue += Number(it.lineTotal || 0);
        productSales.set(it.productId, prevProd);

        const prevCat = categoryPerf.get(category) || { category, qty: 0, revenue: 0 };
        prevCat.qty += it.quantity;
        prevCat.revenue += Number(it.lineTotal || 0);
        categoryPerf.set(category, prevCat);
      }
    }

    return {
      validCount: valid.length,
      cancelledCount: cancelled.length,
      grossRevenue,
      paidRevenue,
      cancelledTotal,
      avgTicket: valid.length > 0 ? grossRevenue / valid.length : 0,
      byPayment,
      deliveryCount,
      deliveryTotal,
      pickupCount,
      pickupTotal,
      topProducts: Array.from(productSales.values()).sort((a, b) => b.qty - a.qty),
      categories: Array.from(categoryPerf.values()).sort((a, b) => b.revenue - a.revenue),
    };
  }, [filteredOrders, products]);

  const buildOrderExportData = () => {
    const headers = [
      'Pedido',
      'Data',
      'Cliente',
      'Telefone',
      'Recebimento',
      'Pagamento',
      'Status Pagamento',
      'Status Pedido',
      'Subtotal',
      'Entrega',
      'Total',
    ];
    const rows = filteredOrders.map((o) => [
      o.orderNumber,
      formatDateTimeBR(o.createdAt),
      o.customerName,
      o.customerPhone,
      o.deliveryMethod === 'delivery' ? 'Entrega' : 'Retirada',
      PAYMENT_METHOD_LABELS[o.paymentMethod],
      o.paymentStatus === 'paid' ? 'Pago' : 'Pendente',
      ORDER_STATUS_LABELS[o.status],
      Number(o.subtotal.toFixed(2)),
      Number(o.deliveryFee.toFixed(2)),
      Number(o.total.toFixed(2)),
    ]);
    return { headers, rows };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#14261C]">
            Relatórios gerenciais
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Análise de faturamento, categorias, modalidades de entrega e exportação em CSV/Excel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const { headers, rows } = buildOrderExportData();
              exportRowsToCsv(`relatorio-vendas-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
            }}
            className="px-3.5 py-2 border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const { headers, rows } = buildOrderExportData();
              exportRowsToExcelXml(
                `relatorio-vendas-${new Date().toISOString().slice(0, 10)}.xls`,
                'Vendas Petshop',
                headers,
                rows
              );
            }}
            className="px-3.5 py-2 bg-[#1E6B52] hover:bg-[#16523E] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Exportar Excel</span>
          </button>
        </div>
      </div>

      {/* Period Filter */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-wrap items-center gap-4 text-xs">
        <span className="font-semibold text-stone-700">Filtrar período:</span>
        <label className="flex items-center gap-2">
          <span className="text-stone-500">De</span>
          <input
            type="date"
            value={dateStart}
            onChange={(e) => setDateStart(e.target.value)}
            className="h-9 px-2.5 border border-stone-300 rounded-lg"
          />
        </label>
        <label className="flex items-center gap-2">
          <span className="text-stone-500">Até</span>
          <input
            type="date"
            value={dateEnd}
            onChange={(e) => setDateEnd(e.target.value)}
            className="h-9 px-2.5 border border-stone-300 rounded-lg"
          />
        </label>
        {(dateStart || dateEnd) && (
          <button
            type="button"
            onClick={() => {
              setDateStart('');
              setDateEnd('');
            }}
            className="text-[#1E6B52] font-medium hover:underline cursor-pointer"
          >
            Limpar período
          </button>
        )}
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="text-xs text-stone-500">Faturamento válido</div>
          <div className="text-2xl font-bold text-[#14261C] tabular-nums mt-1">
            {formatBRL(metrics.grossRevenue)}
          </div>
          <div className="text-xs text-stone-500 mt-1 tabular-nums">
            {metrics.validCount} pedido(s) válido(s)
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="text-xs text-stone-500">Pagamentos confirmados</div>
          <div className="text-2xl font-bold text-[#1E6B52] tabular-nums mt-1">
            {formatBRL(metrics.paidRevenue)}
          </div>
          <div className="text-xs text-stone-500 mt-1 tabular-nums">
            Ticket médio: {formatBRL(metrics.avgTicket)}
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="text-xs text-stone-500">Recebimento</div>
          <div className="text-sm font-semibold text-[#14261C] mt-2 tabular-nums">
            Entrega: {metrics.deliveryCount} ({formatBRL(metrics.deliveryTotal)})
          </div>
          <div className="text-sm font-semibold text-stone-700 mt-1 tabular-nums">
            Retirada: {metrics.pickupCount} ({formatBRL(metrics.pickupTotal)})
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="text-xs text-stone-500">Pedidos cancelados</div>
          <div className="text-2xl font-bold text-rose-700 tabular-nums mt-1">
            {metrics.cancelledCount}
          </div>
          <div className="text-xs text-stone-500 mt-1 tabular-nums">
            Valor cancelado: {formatBRL(metrics.cancelledTotal)}
          </div>
        </div>
      </div>

      {/* Payment Breakdown & Category Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#14261C]">Formas de pagamento escolhidas</h2>
          <div className="divide-y divide-stone-100 text-xs">
            {(Object.keys(metrics.byPayment) as PaymentMethod[]).map((method) => (
              <div key={method} className="py-2.5 flex items-center justify-between">
                <span className="font-medium text-[#14261C]">{PAYMENT_METHOD_LABELS[method]}</span>
                <span className="font-mono tabular-nums text-stone-700">
                  {metrics.byPayment[method].count} ped. ·{' '}
                  <strong>{formatBRL(metrics.byPayment[method].total)}</strong>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#14261C]">Desempenho por categoria</h2>
          {metrics.categories.length === 0 ? (
            <p className="text-xs text-stone-500 py-6 text-center">
              Nenhuma venda registrada no período selecionado.
            </p>
          ) : (
            <div className="divide-y divide-stone-100 text-xs">
              {metrics.categories.map((c) => (
                <div key={c.category} className="py-2.5 flex items-center justify-between">
                  <span className="font-medium text-[#14261C]">{c.category}</span>
                  <span className="font-mono tabular-nums text-stone-700">
                    {c.qty} un. · <strong>{formatBRL(c.revenue)}</strong>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Top Selling Products */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200 text-sm font-semibold text-[#14261C]">
          Produtos mais vendidos no período
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-stone-200 bg-[#FAF9F6] text-stone-500 uppercase">
                <th className="py-2.5 px-4">Produto</th>
                <th className="py-2.5 px-4">SKU</th>
                <th className="py-2.5 px-4">Categoria</th>
                <th className="py-2.5 px-4 text-right">Qtd vendida</th>
                <th className="py-2.5 px-4 text-right">Faturamento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {metrics.topProducts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-stone-500">
                    Sem vendas registradas no período.
                  </td>
                </tr>
              ) : (
                metrics.topProducts.map((p) => (
                  <tr key={p.sku}>
                    <td className="py-2.5 px-4 font-semibold text-[#14261C]">{p.name}</td>
                    <td className="py-2.5 px-4 font-mono text-stone-500">{p.sku}</td>
                    <td className="py-2.5 px-4 text-stone-600">{p.category}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{p.qty}</td>
                    <td className="py-2.5 px-4 text-right font-semibold tabular-nums">
                      {formatBRL(p.revenue)}
                    </td>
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
