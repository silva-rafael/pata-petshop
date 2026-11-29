import { Order, PAYMENT_METHOD_LABELS, StoreSettings } from '../types/petshop';

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(value || 0));
}

export function formatDateTimeBR(value: unknown): string {
  const date = toDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    const fn = (value as { toDate?: () => Date }).toDate;
    if (typeof fn === 'function') return fn();
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const sec = Number((value as { seconds: number }).seconds);
    return new Date(sec * 1000);
  }
  return null;
}

export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function sanitizePhoneForWa(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  if (digits.length >= 10 && digits.length <= 11) return `55${digits}`;
  return digits;
}

export function formatPhoneMask(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function buildWhatsAppOrderMessage(order: Order, settings: StoreSettings): string {
  const lines: string[] = [
    `Olá! Acabei de realizar um pedido pelo site da *${settings.storeName}*.`,
    '',
    `*PEDIDO Nº ${order.orderNumber}*`,
    `Cliente: ${order.customerName}`,
    `Telefone: ${order.customerPhone}`,
    '',
    '*Produtos:*',
  ];

  for (const item of order.items) {
    const variantPart = item.variantLabel && item.variantLabel !== 'Padrão' ? ` (${item.variantLabel})` : '';
    lines.push(`${item.quantity}x ${item.name}${variantPart} — ${formatBRL(item.lineTotal)} (${formatBRL(item.unitPrice)} un.)`);
  }

  lines.push('');
  lines.push(`Subtotal: ${formatBRL(order.subtotal)}`);
  if (order.deliveryMethod === 'delivery') {
    lines.push(`Entrega: ${order.deliveryFee === 0 ? 'Grátis' : formatBRL(order.deliveryFee)}`);
  } else {
    lines.push('Entrega: Retirada na loja (R$ 0,00)');
  }
  lines.push(`*Total: ${formatBRL(order.total)}*`);
  lines.push('');

  const deliveryLabel = order.deliveryMethod === 'delivery' ? 'Entrega em domicílio' : 'Retirada na loja';
  const paymentLabel = PAYMENT_METHOD_LABELS[order.paymentMethod];
  lines.push(`Recebimento: ${deliveryLabel}`);
  lines.push(`Pagamento: ${paymentLabel}`);

  if (order.paymentMethod === 'cash') {
    lines.push(
      order.needsChange && order.changeFor > 0
        ? `Troco: Sim, para ${formatBRL(order.changeFor)}`
        : 'Troco: Não precisa'
    );
  }

  if (order.deliveryMethod === 'delivery' && order.address) {
    const addr = order.address;
    const comp = addr.complement ? `, ${addr.complement}` : '';
    const ref = addr.reference ? ` (Ref: ${addr.reference})` : '';
    lines.push(`Endereço: ${addr.street}, ${addr.number}${comp}, ${addr.neighborhood} — CEP ${addr.cep}${ref}`);
  } else {
    lines.push(`Local de retirada: ${settings.address}`);
  }

  if (order.notes && order.notes.trim()) {
    lines.push(`Observações: ${order.notes.trim()}`);
  }

  lines.push('');
  lines.push('Aguardo a confirmação do pedido. Obrigado!');
  return lines.join('\n');
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const clean = sanitizePhoneForWa(phone);
  return `https://wa.me/${clean}?text=${encodeURIComponent(message)}`;
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escape).join(';'), ...rows.map((r) => r.map(escape).join(';'))].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export function exportRowsToExcelXml(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number>>
): void {
  const xmlEscape = (val: string | number) =>
    String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const headerCells = headers
    .map((h) => `<Cell ss:StyleID="Header"><Data ss:Type="String">${xmlEscape(h)}</Data></Cell>`)
    .join('');

  const dataRows = rows
    .map((r) => {
      const cells = r
        .map((cell) => {
          const isNum = typeof cell === 'number' && !Number.isNaN(cell);
          return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${xmlEscape(cell)}</Data></Cell>`;
        })
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#14261C"/>
   <Interior ss:Color="#E6EFEA" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${xmlEscape(sheetName.slice(0, 31))}">
  <Table>
   <Row>${headerCells}</Row>
   ${dataRows}
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  triggerDownload(blob, filename.endsWith('.xls') ? filename : `${filename}.xls`);
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
