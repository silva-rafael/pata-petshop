import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MapPin,
  MessageCircle,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { createGuestOrder } from '../lib/firestoreService';
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  formatBRL,
  formatPhoneMask,
} from '../lib/formatters';
import { DeliveryMethod, Order, PAYMENT_METHOD_LABELS, PaymentMethod } from '../types/petshop';

interface CheckoutModalProps {
  open: boolean;
  onClose: () => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({ open, onClose }) => {
  const { user } = useAuth();
  const { settings, products, cart, cartSubtotal, clearCart } = useStore();

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('delivery');
  const [cep, setCep] = useState('');
  const [street, setStreet] = useState('');
  const [number, setNumber] = useState('');
  const [neighborhood, setNeighborhood] = useState(
    settings.deliveryNeighborhoods[0]?.name || ''
  );
  const [customNeighborhood, setCustomNeighborhood] = useState('');
  const [complement, setComplement] = useState('');
  const [reference, setReference] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    settings.acceptedPayments[0] || 'pix'
  );
  const [needsChange, setNeedsChange] = useState(false);
  const [changeFor, setChangeFor] = useState('');
  const [notes, setNotes] = useState('');
  const [cepLoading, setCepLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);

  // Stable idempotency key per checkout attempt
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  );

  const effectiveNeighborhood =
    neighborhood === '__other__' ? customNeighborhood.trim() : neighborhood;

  const estimatedDeliveryFee = useMemo(() => {
    if (deliveryMethod === 'pickup') return 0;
    if (settings.freeShippingThreshold > 0 && cartSubtotal >= settings.freeShippingThreshold) {
      return 0;
    }
    const found = settings.deliveryNeighborhoods.find(
      (n) => n.name.toLowerCase() === effectiveNeighborhood.toLowerCase()
    );
    return found ? found.fee : settings.defaultDeliveryFee;
  }, [deliveryMethod, settings, cartSubtotal, effectiveNeighborhood]);

  const estimatedTotal = Math.round((cartSubtotal + estimatedDeliveryFee) * 100) / 100;

  if (!open) return null;

  const handleCepLookup = async (rawCep: string) => {
    const clean = rawCep.replace(/\D/g, '').slice(0, 8);
    setCep(clean.length > 5 ? `${clean.slice(0, 5)}-${clean.slice(5)}` : clean);
    if (clean.length !== 8) return;

    setCepLoading(true);
    try {
      const resp = await fetch(`/api/cep/${clean}`);
      if (resp.ok) {
        const data = await resp.json();
        if (data.street) setStreet(data.street);
        if (data.neighborhood) {
          const matched = settings.deliveryNeighborhoods.find(
            (n) => n.name.toLowerCase() === String(data.neighborhood).toLowerCase()
          );
          if (matched) {
            setNeighborhood(matched.name);
          } else {
            setNeighborhood('__other__');
            setCustomNeighborhood(data.neighborhood);
          }
        }
      }
    } catch {
      // Manual input remains available
    } finally {
      setCepLoading(false);
    }
  };

  const handleCopyPix = async () => {
    try {
      await navigator.clipboard.writeText(settings.pixKey);
      setCopiedPix(true);
      setTimeout(() => setCopiedPix(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleClose = () => {
    setConfirmedOrder(null);
    setErrorMsg('');
    setIdempotencyKey(`${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (cart.length === 0) {
      setErrorMsg('Sua sacola está vazia.');
      return;
    }
    if (customerName.trim().length < 2) {
      setErrorMsg('Informe seu nome completo.');
      return;
    }
    if (customerPhone.replace(/\D/g, '').length < 10) {
      setErrorMsg('Informe um telefone/WhatsApp válido com DDD.');
      return;
    }
    if (deliveryMethod === 'delivery') {
      if (cep.replace(/\D/g, '').length !== 8 || !street.trim() || !number.trim() || !effectiveNeighborhood) {
        setErrorMsg('Preencha CEP, endereço, número e bairro para entrega em domicílio.');
        return;
      }
    }

    const parsedChangeFor = needsChange ? Number(changeFor.replace(',', '.')) : 0;
    if (paymentMethod === 'cash' && needsChange && (Number.isNaN(parsedChangeFor) || parsedChangeFor < estimatedTotal)) {
      setErrorMsg('Informe um valor de troco igual ou maior que o total do pedido.');
      return;
    }

    setSubmitting(true);
    try {
      // 1. Validate & calculate authoritative prices, fees, stock & idempotency on server
      const prepResp = await fetch('/api/orders/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey,
          deliveryMethod,
          neighborhood: effectiveNeighborhood,
          paymentMethod,
          needsChange,
          changeFor: parsedChangeFor,
          items: cart.map((c) => ({
            productId: c.productId,
            variantId: c.variantId,
            quantity: c.quantity,
          })),
        }),
      });

      const prepData = await prepResp.json();
      if (!prepResp.ok) {
        setErrorMsg(prepData.error || 'Não foi possível validar o pedido.');
        setSubmitting(false);
        return;
      }

      const nowIso = new Date().toISOString();
      const orderPayload = {
        orderNumber: prepData.orderNumber as string,
        idempotencyKey,
        customerUid: user?.uid || null,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim(),
        deliveryMethod,
        address:
          deliveryMethod === 'delivery'
            ? {
                cep: cep.trim(),
                street: street.trim(),
                number: number.trim(),
                neighborhood: effectiveNeighborhood,
                complement: complement.trim(),
                reference: reference.trim(),
              }
            : null,
        paymentMethod,
        needsChange: Boolean(prepData.needsChange),
        changeFor: Number(prepData.changeFor || 0),
        paymentStatus: 'pending' as const,
        status: 'awaiting_confirmation' as const,
        items: prepData.items,
        subtotal: Number(prepData.subtotal),
        deliveryFee: Number(prepData.deliveryFee),
        total: Number(prepData.total),
        notes: notes.trim(),
        internalNotes: '',
        stockDeducted: false,
        statusHistory: [
          {
            status: 'awaiting_confirmation' as const,
            paymentStatus: 'pending' as const,
            note: 'Pedido criado pelo cliente na loja virtual.',
            actorName: customerName.trim(),
            actorEmail: customerEmail.trim() || 'cliente',
            timestampIso: nowIso,
          },
        ],
      };

      // 2. Save order directly into Firestore BEFORE opening WhatsApp
      const orderId = prepData.orderId as string;
      await createGuestOrder(orderId, orderPayload);

      const finalOrder: Order = {
        id: orderId,
        ...orderPayload,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      clearCart();
      setConfirmedOrder(finalOrder);

      // 3. Trigger WhatsApp link automatically via anchor click after DB persistence
      const waMessage = buildWhatsAppOrderMessage(finalOrder, settings);
      const waUrl = buildWhatsAppUrl(settings.whatsappNumber, waMessage);
      const link = document.createElement('a');
      link.href = waUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao registrar seu pedido. Tente novamente.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    const waUrl = buildWhatsAppUrl(
      settings.whatsappNumber,
      buildWhatsAppOrderMessage(confirmedOrder, settings)
    );

    return (
      <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white border border-stone-200 rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-6 shadow-xl">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-[#EEF4F1] text-[#1E6B52] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-mono text-stone-500">
                  PEDIDO Nº {confirmedOrder.orderNumber}
                </p>
                <h2 className="font-serif text-2xl font-semibold text-[#14261C]">
                  Pedido registrado!
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Fechar"
              className="p-2 rounded-lg text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <p className="text-sm text-stone-600 leading-relaxed">
            Seu pedido já está salvo no sistema da <strong>{settings.storeName}</strong>. Caso o
            WhatsApp não tenha aberto automaticamente, clique no botão abaixo para enviar o resumo
            para a nossa equipe.
          </p>

          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3.5 px-5 bg-[#1E6B52] hover:bg-[#16523E] text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
          >
            <MessageCircle className="w-5 h-5" />
            <span>Enviar pedido no WhatsApp agora</span>
            <ExternalLink className="w-4 h-4" />
          </a>

          {confirmedOrder.paymentMethod === 'pix' && settings.pixKey && (
            <div className="bg-[#FAF9F6] border border-stone-200 rounded-xl p-4 space-y-2">
              <p className="text-xs font-semibold text-[#14261C]">
                Dados PIX para pagamento direto à loja
              </p>
              <div className="flex items-center justify-between gap-2 bg-white border border-stone-200 rounded-lg px-3 py-2">
                <span className="text-xs font-mono text-stone-800 truncate">{settings.pixKey}</span>
                <button
                  type="button"
                  onClick={handleCopyPix}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1E6B52] hover:underline shrink-0 cursor-pointer"
                >
                  {copiedPix ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedPix ? 'Copiada' : 'Copiar'}</span>
                </button>
              </div>
              <p className="text-xs text-stone-500">
                {settings.pixHolderName} · A confirmação do pagamento será feita pela nossa equipe no
                atendimento.
              </p>
            </div>
          )}

          <div className="border-t border-stone-200 pt-4 space-y-2 text-sm">
            {confirmedOrder.items.map((item, i) => (
              <div key={i} className="flex justify-between gap-4 text-stone-700">
                <span>
                  {item.quantity}x {item.name} ({item.variantLabel})
                </span>
                <span className="tabular-nums font-medium">{formatBRL(item.lineTotal)}</span>
              </div>
            ))}
            <div className="border-t border-stone-200 pt-2 flex justify-between font-bold text-[#14261C]">
              <span>Total</span>
              <span className="tabular-nums">{formatBRL(confirmedOrder.total)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="w-full py-2.5 border border-stone-300 rounded-lg text-sm font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            Voltar para a vitrine
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Finalizar pedido"
    >
      <div className="bg-[#FAF9F6] border border-stone-200 rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="px-6 py-4 bg-white border-b border-stone-200 flex items-center justify-between sticky top-0 z-10">
          <div>
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#14261C]">
              Finalizar pedido
            </h2>
            <p className="text-xs text-stone-500">
              Sem necessidade de cadastro · Pagamento combinado diretamente com a loja
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar checkout"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 text-sm px-4 py-3 rounded-xl">
              {errorMsg}
            </div>
          )}

          {/* Customer Info */}
          <section className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[#14261C]">1. Seus dados</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Nome completo *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ex.: Maria Clara Oliveira"
                  className="w-full h-11 px-3.5 rounded-lg border border-stone-300 text-sm focus:outline-none focus:border-[#1E6B52]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Telefone / WhatsApp *
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(formatPhoneMask(e.target.value))}
                  placeholder="(11) 99999-9999"
                  className="w-full h-11 px-3.5 rounded-lg border border-stone-300 text-sm focus:outline-none focus:border-[#1E6B52]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  E-mail (opcional)
                </label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="seuemail@exemplo.com"
                  className="w-full h-11 px-3.5 rounded-lg border border-stone-300 text-sm focus:outline-none focus:border-[#1E6B52]"
                />
              </div>
            </div>
          </section>

          {/* Delivery Method */}
          <section className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[#14261C]">2. Forma de recebimento</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDeliveryMethod('delivery')}
                className={`p-4 rounded-xl border text-left flex items-start gap-3 transition-colors cursor-pointer ${
                  deliveryMethod === 'delivery'
                    ? 'border-[#1E6B52] bg-[#EEF4F1]/60'
                    : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                <Truck className="w-5 h-5 text-[#1E6B52] shrink-0 mt-0.5" />
                <div>
                  <span className="block text-sm font-semibold text-[#14261C]">
                    Entrega em domicílio
                  </span>
                  <span className="block text-xs text-stone-500 mt-0.5">
                    Receba no seu endereço conforme taxa do bairro
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setDeliveryMethod('pickup')}
                className={`p-4 rounded-xl border text-left flex items-start gap-3 transition-colors cursor-pointer ${
                  deliveryMethod === 'pickup'
                    ? 'border-[#1E6B52] bg-[#EEF4F1]/60'
                    : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                <Store className="w-5 h-5 text-[#1E6B52] shrink-0 mt-0.5" />
                <div>
                  <span className="block text-sm font-semibold text-[#14261C]">
                    Retirada na loja
                  </span>
                  <span className="block text-xs text-stone-500 mt-0.5">
                    Grátis · Retire direto no balcão
                  </span>
                </div>
              </button>
            </div>

            {deliveryMethod === 'pickup' ? (
              <div className="bg-[#FAF9F6] border border-stone-200 rounded-xl p-4 space-y-1.5 text-xs text-stone-600">
                <div className="flex items-center gap-2 font-semibold text-[#14261C] text-sm">
                  <MapPin className="w-4 h-4 text-[#1E6B52]" />
                  <span>{settings.address}</span>
                </div>
                <p>{settings.cityState}</p>
                <p>Horário de funcionamento: {settings.openingHours}</p>
                {settings.pickupInstructions && <p>{settings.pickupInstructions}</p>}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-3.5 pt-1">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    CEP * {cepLoading ? '(buscando...)' : ''}
                  </label>
                  <input
                    type="text"
                    required
                    value={cep}
                    onChange={(e) => handleCepLookup(e.target.value)}
                    placeholder="00000-000"
                    className="w-full h-11 px-3.5 rounded-lg border border-stone-300 text-sm focus:outline-none focus:border-[#1E6B52]"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Bairro *
                  </label>
                  <select
                    value={neighborhood}
                    onChange={(e) => setNeighborhood(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-lg border border-stone-300 text-sm bg-white focus:outline-none focus:border-[#1E6B52]"
                  >
                    {settings.deliveryNeighborhoods.map((n) => (
                      <option key={n.name} value={n.name}>
                        {n.name} — {formatBRL(n.fee)} ({n.estimatedTime})
                      </option>
                    ))}
                    <option value="__other__">
                      Outro bairro — {formatBRL(settings.defaultDeliveryFee)}
                    </option>
                  </select>
                </div>

                {neighborhood === '__other__' && (
                  <div className="sm:col-span-6">
                    <label className="block text-xs font-medium text-stone-600 mb-1">
                      Informe o nome do bairro *
                    </label>
                    <input
                      type="text"
                      required
                      value={customNeighborhood}
                      onChange={(e) => setCustomNeighborhood(e.target.value)}
                      placeholder="Nome do bairro"
                      className="w-full h-11 px-3.5 rounded-lg border border-stone-300 text-sm focus:outline-none focus:border-[#1E6B52]"
                    />
                  </div>
                )}

                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Endereço (Rua / Avenida) *
                  </label>
                  <input
                    type="text"
                    required
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    placeholder="Rua das Flores"
                    className="w-full h-11 px-3.5 rounded-lg border border-stone-300 text-sm focus:outline-none focus:border-[#1E6B52]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-stone-600 mb-1">Número *</label>
                  <input
                    type="text"
                    required
                    value={number}
                    onChange={(e) => setNumber(e.target.value)}
                    placeholder="100"
                    className="w-full h-11 px-3.5 rounded-lg border border-stone-300 text-sm focus:outline-none focus:border-[#1E6B52]"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Complemento
                  </label>
                  <input
                    type="text"
                    value={complement}
                    onChange={(e) => setComplement(e.target.value)}
                    placeholder="Apto, bloco, casa"
                    className="w-full h-11 px-3.5 rounded-lg border border-stone-300 text-sm focus:outline-none focus:border-[#1E6B52]"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Ponto de referência
                  </label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Próximo à praça"
                    className="w-full h-11 px-3.5 rounded-lg border border-stone-300 text-sm focus:outline-none focus:border-[#1E6B52]"
                  />
                </div>
              </div>
            )}
          </section>

          {/* Payment Selection (No Gateway) */}
          <section className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#14261C]">
                3. Forma de pagamento (direto com a loja)
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Nenhuma cobrança é processada pelo site. A confirmação ocorre diretamente com nossa
                equipe.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {settings.acceptedPayments.map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(method)}
                  className={`px-3 py-3 rounded-xl border text-xs font-semibold text-center transition-colors cursor-pointer ${
                    paymentMethod === method
                      ? 'border-[#1E6B52] bg-[#EEF4F1] text-[#14261C]'
                      : 'border-stone-200 text-stone-700 hover:border-stone-300'
                  }`}
                >
                  {PAYMENT_METHOD_LABELS[method]}
                </button>
              ))}
            </div>

            {paymentMethod === 'pix' && (
              <div className="bg-[#FAF9F6] border border-stone-200 rounded-xl p-4 space-y-2 text-xs">
                <p className="font-semibold text-[#14261C]">Chave PIX da loja</p>
                <div className="flex items-center justify-between gap-2 bg-white border border-stone-200 rounded-lg px-3 py-2">
                  <span className="font-mono text-stone-800 truncate">{settings.pixKey}</span>
                  <button
                    type="button"
                    onClick={handleCopyPix}
                    className="text-[#1E6B52] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copiedPix ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedPix ? 'Copiada' : 'Copiar chave'}</span>
                  </button>
                </div>
                <p className="text-stone-500">
                  Favorecido: {settings.pixHolderName}. {settings.bankInfo}
                </p>
              </div>
            )}

            {paymentMethod === 'cash' && (
              <div className="bg-[#FAF9F6] border border-stone-200 rounded-xl p-4 space-y-3">
                <label className="flex items-center gap-2.5 text-sm text-[#14261C] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={needsChange}
                    onChange={(e) => setNeedsChange(e.target.checked)}
                    className="w-4 h-4 accent-[#1E6B52]"
                  />
                  <span>Preciso de troco</span>
                </label>

                {needsChange && (
                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1">
                      Troco para qual valor? (Total: {formatBRL(estimatedTotal)})
                    </label>
                    <input
                      type="text"
                      required
                      value={changeFor}
                      onChange={(e) => setChangeFor(e.target.value)}
                      placeholder="Ex.: 200,00"
                      className="w-full sm:w-56 h-10 px-3 rounded-lg border border-stone-300 text-sm bg-white focus:outline-none focus:border-[#1E6B52]"
                    />
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Notes & Summary */}
          <section className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Observações do pedido (opcional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: Tocar interfone 24, entregar após as 17h..."
                className="w-full p-3 rounded-lg border border-stone-300 text-sm focus:outline-none focus:border-[#1E6B52]"
              />
            </div>

            <div className="border-t border-stone-200 pt-4 space-y-2 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal ({cart.reduce((s, i) => s + i.quantity, 0)} itens)</span>
                <span className="tabular-nums font-medium">{formatBRL(cartSubtotal)}</span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>Taxa de entrega</span>
                <span className="tabular-nums font-medium">
                  {deliveryMethod === 'pickup'
                    ? 'Retirada (R$ 0,00)'
                    : estimatedDeliveryFee === 0
                    ? 'Grátis'
                    : formatBRL(estimatedDeliveryFee)}
                </span>
              </div>
              <div className="flex justify-between text-lg font-bold text-[#14261C] pt-1 border-t border-stone-100">
                <span>Total estimado</span>
                <span className="tabular-nums">{formatBRL(estimatedTotal)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 px-6 bg-[#1E6B52] hover:bg-[#16523E] disabled:bg-stone-400 text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <MessageCircle className="w-5 h-5" />
              <span>
                {submitting
                  ? 'Salvando pedido...'
                  : 'Confirmar pedido e enviar no WhatsApp'}
              </span>
            </button>
          </section>
        </form>
      </div>
    </div>
  );
};
