import React, { useEffect, useState } from 'react';
import { Download, Plus, Shield, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { SUPER_ADMIN_EMAIL } from '../../lib/firebase';
import {
  deleteStaffUser,
  restoreStoreSnapshot,
  saveStaffUser,
  saveStoreSettings,
} from '../../lib/firestoreService';
import { formatDateTimeBR } from '../../lib/formatters';
import {
  AuditLog,
  Customer,
  DeliveryNeighborhood,
  Order,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  ROLE_LABELS,
  StaffRole,
  StaffUser,
  StockMovement,
  StoreSettings,
} from '../../types/petshop';

interface AdminUsersAndSettingsProps {
  mode: 'settings' | 'users';
  staffUsers: StaffUser[];
  auditLogs: AuditLog[];
  orders: Order[];
  customers: Customer[];
  movements: StockMovement[];
}

export const AdminUsersAndSettings: React.FC<AdminUsersAndSettingsProps> = ({
  mode,
  staffUsers,
  auditLogs,
  orders,
  customers,
  movements,
}) => {
  const { getIdToken } = useAuth();
  const { settings, categories, brands, products, logAdminAction } = useStore();

  // Settings form
  const [form, setForm] = useState<StoreSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState('');
  const [uploadingBanner, setUploadingBanner] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  // Staff user form
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<StaffRole>('attendant');
  const [userFeedback, setUserFeedback] = useState('');
  const [restoreFeedback, setRestoreFeedback] = useState('');

  const handleUploadAsset = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'bannerImageUrl' | 'logoUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBanner(true);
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
      if (resp.ok && data.url) {
        setForm((prev) => ({ ...prev, [field]: data.url }));
      }
    } finally {
      setUploadingBanner(false);
      e.target.value = '';
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsFeedback('');
    try {
      await saveStoreSettings(form);
      await logAdminAction(
        'Atualização de configurações da loja',
        'settings',
        'store',
        `Loja "${form.storeName}", WhatsApp ${form.whatsappNumber}, política ${form.stockPolicy}.`
      );
      setSettingsFeedback('Configurações salvas com sucesso no banco de dados.');
    } catch (err) {
      setSettingsFeedback(
        err instanceof Error ? err.message : 'Erro ao salvar configurações no Firestore.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailClean = staffEmail.trim().toLowerCase();
    if (!emailClean || !staffName.trim()) return;
    setUserFeedback('');
    try {
      await saveStaffUser({
        email: emailClean,
        name: staffName.trim(),
        role: staffRole,
        active: true,
      });
      await logAdminAction(
        'Cadastro de usuário administrativo',
        'staff_user',
        emailClean,
        `${staffName.trim()} (${ROLE_LABELS[staffRole]})`
      );
      setStaffEmail('');
      setStaffName('');
      setUserFeedback('Usuário cadastrado com sucesso. Ele já pode acessar com sua conta Google.');
    } catch (err) {
      setUserFeedback(
        err instanceof Error ? err.message : 'Erro ao cadastrar usuário no Firestore.'
      );
    }
  };

  const handleDownloadBackup = () => {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      version: 1,
      settings,
      categories,
      brands,
      products,
      orders,
      customers,
      stock_movements: movements,
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-patanobre-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreFeedback('');
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.settings || !Array.isArray(parsed.products)) {
        setRestoreFeedback('Arquivo de backup inválido.');
        return;
      }

      await restoreStoreSnapshot(parsed);
      await logAdminAction(
        'Restauração de backup',
        'system',
        'restore',
        `Restaurados ${parsed.products.length} produtos e configurações da loja.`
      );
      setRestoreFeedback('Backup restaurado com sucesso.');
    } catch {
      setRestoreFeedback('Não foi possível restaurar o arquivo JSON selecionado.');
    } finally {
      e.target.value = '';
    }
  };

  if (mode === 'settings') {
    return (
      <form onSubmit={handleSaveSettings} className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-2xl font-semibold text-[#14261C]">
              Configurações da loja
            </h1>
            <p className="text-xs text-stone-500 mt-0.5">
              Personalize identidade, WhatsApp, PIX, taxas por bairro e regras de entrega.
            </p>
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="px-5 py-2.5 bg-[#1E6B52] hover:bg-[#16523E] text-white text-xs font-semibold rounded-lg cursor-pointer self-start"
          >
            {savingSettings ? 'Salvando...' : 'Salvar configurações'}
          </button>
        </div>

        {settingsFeedback && (
          <div className="bg-[#EEF4F1] border border-[#1E6B52]/30 text-[#14261C] text-xs px-4 py-3 rounded-xl">
            {settingsFeedback}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Identity & Banner */}
          <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#14261C]">Identidade e banner principal</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs text-stone-600 mb-1">Nome da loja *</label>
                <input
                  type="text"
                  required
                  value={form.storeName}
                  onChange={(e) => setForm({ ...form, storeName: e.target.value })}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-stone-600 mb-1">Slogan</label>
                <input
                  type="text"
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-stone-600 mb-1">Título do banner</label>
                <input
                  type="text"
                  value={form.bannerTitle}
                  onChange={(e) => setForm({ ...form, bannerTitle: e.target.value })}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-stone-600 mb-1">Subtítulo do banner</label>
                <textarea
                  rows={2}
                  value={form.bannerSubtitle}
                  onChange={(e) => setForm({ ...form, bannerSubtitle: e.target.value })}
                  className="w-full p-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-stone-600 mb-1">Faixa de aviso no topo</label>
                <input
                  type="text"
                  value={form.promoStripText}
                  onChange={(e) => setForm({ ...form, promoStripText: e.target.value })}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div className="sm:col-span-2 flex items-center gap-3">
                <label className="px-3.5 py-2 border border-stone-300 rounded-lg text-xs font-medium cursor-pointer inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingBanner ? 'Enviando...' : 'Trocar imagem do banner'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleUploadAsset(e, 'bannerImageUrl')}
                    className="hidden"
                  />
                </label>
                <span className="text-xs text-stone-400 truncate">{form.bannerImageUrl}</span>
              </div>
            </div>
          </div>

          {/* Contacts, Address & Pickup */}
          <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#14261C]">Contatos, WhatsApp e endereço</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-stone-600 mb-1">
                  WhatsApp oficial (com DDI 55) *
                </label>
                <input
                  type="text"
                  required
                  value={form.whatsappNumber}
                  onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                  placeholder="5511999998888"
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-600 mb-1">Telefone fixo</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-600 mb-1">E-mail de contato</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-600 mb-1">Instagram URL</label>
                <input
                  type="text"
                  value={form.instagramUrl}
                  onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-stone-600 mb-1">Endereço da loja *</label>
                <input
                  type="text"
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-stone-600 mb-1">
                  Horários de funcionamento *
                </label>
                <input
                  type="text"
                  required
                  value={form.openingHours}
                  onChange={(e) => setForm({ ...form, openingHours: e.target.value })}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-stone-600 mb-1">
                  Instruções de retirada na loja
                </label>
                <textarea
                  rows={2}
                  value={form.pickupInstructions}
                  onChange={(e) => setForm({ ...form, pickupInstructions: e.target.value })}
                  className="w-full p-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
            </div>
          </div>

          {/* PIX & Payments */}
          <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#14261C]">PIX e formas de pagamento</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-stone-600 mb-1">Chave PIX cadastrada</label>
                <input
                  type="text"
                  value={form.pixKey}
                  onChange={(e) => setForm({ ...form, pixKey: e.target.value })}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-600 mb-1">Titular / Favorecido</label>
                <input
                  type="text"
                  value={form.pixHolderName}
                  onChange={(e) => setForm({ ...form, pixHolderName: e.target.value })}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-600 mb-1">
                  Dados bancários informativos
                </label>
                <input
                  type="text"
                  value={form.bankInfo}
                  onChange={(e) => setForm({ ...form, bankInfo: e.target.value })}
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
                />
              </div>

              <div className="pt-1">
                <span className="block text-xs font-medium text-stone-600 mb-2">
                  Métodos exibidos no checkout:
                </span>
                <div className="flex flex-wrap gap-3 text-xs">
                  {(['pix', 'credit_card', 'debit_card', 'cash'] as PaymentMethod[]).map((m) => (
                    <label key={m} className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.acceptedPayments.includes(m)}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...form.acceptedPayments, m]
                            : form.acceptedPayments.filter((x) => x !== m);
                          setForm({ ...form, acceptedPayments: next });
                        }}
                        className="accent-[#1E6B52]"
                      />
                      <span>{PAYMENT_METHOD_LABELS[m]}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-stone-100">
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Política de baixa automática no estoque
                </label>
                <select
                  value={form.stockPolicy}
                  onChange={(e) =>
                    setForm({ ...form, stockPolicy: e.target.value as 'on_confirm' | 'on_payment' })
                  }
                  className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm bg-white"
                >
                  <option value="on_confirm">Ao confirmar o pedido</option>
                  <option value="on_payment">Ao confirmar o pagamento</option>
                </select>
              </div>
            </div>
          </div>

          {/* Delivery Fees & Neighborhoods */}
          <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#14261C]">
                Taxas de entrega e bairros atendidos
              </h2>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    deliveryNeighborhoods: [
                      ...form.deliveryNeighborhoods,
                      { name: '', fee: form.defaultDeliveryFee, estimatedTime: '45 min' },
                    ],
                  })
                }
                className="text-xs font-semibold text-[#1E6B52] inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar bairro</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-stone-600 mb-1">Taxa padrão (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  value={form.defaultDeliveryFee}
                  onChange={(e) => setForm({ ...form, defaultDeliveryFee: Number(e.target.value) })}
                  className="w-full h-9 px-2.5 border border-stone-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-stone-600 mb-1">Frete grátis acima</label>
                <input
                  type="number"
                  step="0.01"
                  value={form.freeShippingThreshold}
                  onChange={(e) =>
                    setForm({ ...form, freeShippingThreshold: Number(e.target.value) })
                  }
                  className="w-full h-9 px-2.5 border border-stone-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-stone-600 mb-1">Pedido mínimo (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  value={form.minOrderValue}
                  onChange={(e) => setForm({ ...form, minOrderValue: Number(e.target.value) })}
                  className="w-full h-9 px-2.5 border border-stone-300 rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {form.deliveryNeighborhoods.map((n: DeliveryNeighborhood, idx: number) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={n.name}
                    onChange={(e) => {
                      const next = [...form.deliveryNeighborhoods];
                      next[idx] = { ...n, name: e.target.value };
                      setForm({ ...form, deliveryNeighborhoods: next });
                    }}
                    placeholder="Bairro"
                    className="col-span-5 h-9 px-2.5 border border-stone-300 rounded-lg text-xs"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={n.fee}
                    onChange={(e) => {
                      const next = [...form.deliveryNeighborhoods];
                      next[idx] = { ...n, fee: Number(e.target.value) };
                      setForm({ ...form, deliveryNeighborhoods: next });
                    }}
                    placeholder="Taxa"
                    className="col-span-3 h-9 px-2.5 border border-stone-300 rounded-lg text-xs"
                  />
                  <input
                    type="text"
                    value={n.estimatedTime}
                    onChange={(e) => {
                      const next = [...form.deliveryNeighborhoods];
                      next[idx] = { ...n, estimatedTime: e.target.value };
                      setForm({ ...form, deliveryNeighborhoods: next });
                    }}
                    placeholder="Prazo"
                    className="col-span-3 h-9 px-2.5 border border-stone-300 rounded-lg text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        deliveryNeighborhoods: form.deliveryNeighborhoods.filter(
                          (_, i) => i !== idx
                        ),
                      })
                    }
                    className="col-span-1 text-rose-600 flex justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-[#14261C]">
          Usuários, permissões e backup
        </h1>
        <p className="text-xs text-stone-500 mt-0.5">
          Controle de acesso por função (Administrador, Gerente, Atendente), auditoria e backup.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Add Staff Form */}
        <form
          onSubmit={handleAddStaff}
          className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-5 space-y-4 h-fit"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-[#14261C]">
            <Shield className="w-4 h-4 text-[#1E6B52]" />
            <span>Adicionar usuário da equipe</span>
          </div>
          {userFeedback && (
            <div className="bg-[#EEF4F1] border border-[#1E6B52]/30 text-[#14261C] text-xs px-3 py-2 rounded-lg">
              {userFeedback}
            </div>
          )}
          <div>
            <label className="block text-xs text-stone-600 mb-1">Nome completo *</label>
            <input
              type="text"
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-stone-600 mb-1">E-mail Google *</label>
            <input
              type="email"
              required
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              placeholder="colaborador@gmail.com"
              className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-stone-600 mb-1">Nível de permissão *</label>
            <select
              value={staffRole}
              onChange={(e) => setStaffRole(e.target.value as StaffRole)}
              className="w-full h-10 px-3 border border-stone-300 rounded-lg text-sm bg-white"
            >
              <option value="attendant">Atendente (Pedidos e Clientes)</option>
              <option value="manager">Gerente (Pedidos, Produtos e Relatórios)</option>
              <option value="admin">Administrador (Acesso completo)</option>
            </select>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 bg-[#1E6B52] hover:bg-[#16523E] text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Autorizar acesso
          </button>
        </form>

        {/* Staff List + Backup */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-200 text-sm font-semibold text-[#14261C]">
              Usuários autorizados
            </div>
            <div className="divide-y divide-stone-100 text-xs">
              <div className="p-4 flex items-center justify-between bg-[#FAF9F6]">
                <div>
                  <div className="font-semibold text-[#14261C]">Proprietário Principal</div>
                  <div className="font-mono text-stone-500">{SUPER_ADMIN_EMAIL}</div>
                </div>
                <span className="font-semibold text-[#1E6B52]">Administrador (Raiz)</span>
              </div>

              {staffUsers.map((u) => (
                <div key={u.email} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-[#14261C]">{u.name}</div>
                    <div className="font-mono text-stone-500">{u.email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-stone-700 font-medium">{ROLE_LABELS[u.role]}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await saveStaffUser({
                          ...u,
                          active: !u.active,
                        });
                      }}
                      className={`px-2.5 py-1 rounded border cursor-pointer ${
                        u.active
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-stone-200 bg-stone-100 text-stone-500'
                      }`}
                    >
                      {u.active ? 'Ativo' : 'Bloqueado'}
                    </button>
                    {u.email !== SUPER_ADMIN_EMAIL && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteStaffUser(u.email);
                        }}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Backup & Recovery */}
          <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#14261C]">
              Rotina de backup e recuperação de dados
            </h2>
            <p className="text-xs text-stone-500">
              Exporte uma cópia completa em JSON (produtos, pedidos, clientes, estoque e
              configurações) ou restaure o catálogo a partir de um backup anterior.
            </p>
            {restoreFeedback && (
              <div className="bg-[#EEF4F1] border border-[#1E6B52]/30 text-[#14261C] text-xs px-3 py-2 rounded-lg">
                {restoreFeedback}
              </div>
            )}
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="px-4 py-2 bg-[#14261C] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar backup JSON</span>
              </button>
              <label className="px-4 py-2 border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Restaurar catálogo de JSON</span>
                <input
                  type="file"
                  accept="application/json"
                  onChange={handleRestoreBackup}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Audit Log */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200 text-sm font-semibold text-[#14261C]">
          Histórico de ações administrativas (Auditoria)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-stone-200 bg-[#FAF9F6] text-stone-500 uppercase">
                <th className="py-2.5 px-4">Data</th>
                <th className="py-2.5 px-4">Usuário</th>
                <th className="py-2.5 px-4">Função</th>
                <th className="py-2.5 px-4">Ação</th>
                <th className="py-2.5 px-4">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-stone-500">
                    Nenhuma ação administrativa registrada ainda.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 font-mono text-stone-500 whitespace-nowrap">
                      {formatDateTimeBR(log.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#14261C]">{log.actorEmail}</td>
                    <td className="py-2.5 px-4 text-stone-600">{ROLE_LABELS[log.actorRole]}</td>
                    <td className="py-2.5 px-4 font-semibold text-[#14261C]">{log.action}</td>
                    <td className="py-2.5 px-4 text-stone-600">{log.details}</td>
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
