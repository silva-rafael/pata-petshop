import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Boxes,
  Database,
  LayoutDashboard,
  LogOut,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import {
  subscribeAuditLogs,
  subscribeCustomers,
  subscribeOrders,
  subscribeStaffUsers,
  subscribeStockMovements,
} from '../../lib/firestoreService';
import {
  AuditLog,
  Customer,
  Order,
  OrderStatus,
  ROLE_LABELS,
  StaffUser,
  StockMovement,
} from '../../types/petshop';
import { AdminCustomers } from './AdminCustomers';
import { AdminInventory } from './AdminInventory';
import { AdminOrders } from './AdminOrders';
import { AdminOverview } from './AdminOverview';
import { AdminProducts } from './AdminProducts';
import { AdminReports } from './AdminReports';
import { AdminUsersAndSettings } from './AdminUsersAndSettings';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'products'
  | 'inventory'
  | 'customers'
  | 'reports'
  | 'users'
  | 'settings';

export const AdminDashboard: React.FC = () => {
  const { user, loading, role, isStaff, isManagerOrAdmin, isAdmin, signInWithGoogle, logout } =
    useAuth();
  const { isUsingStarterFallback, seedInitialDatabase } = useStore();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [staffUsers, setStaffUsers] = useState<StaffUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    if (!isStaff) return;

    const unsubOrders = subscribeOrders(setOrders);
    const unsubCustomers = subscribeCustomers(setCustomers);
    const unsubMovements = subscribeStockMovements(setMovements);

    return () => {
      unsubOrders();
      unsubCustomers();
      unsubMovements();
    };
  }, [isStaff]);

  useEffect(() => {
    if (!isAdmin) return;

    const unsubStaff = subscribeStaffUsers(setStaffUsers);
    const unsubLogs = subscribeAuditLogs(setAuditLogs);

    return () => {
      unsubStaff();
      unsubLogs();
    };
  }, [isAdmin]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-20 text-center text-sm text-stone-500">
        Verificando credenciais...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-5 shadow-xs">
          <div className="w-12 h-12 rounded-xl bg-[#EEF4F1] text-[#1E6B52] flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-serif text-2xl font-semibold text-[#14261C]">
              Painel Administrativo
            </h1>
            <p className="text-sm text-stone-500">
              Acesso exclusivo para proprietário, gerentes e atendentes autorizados.
            </p>
          </div>
          <button
            type="button"
            onClick={signInWithGoogle}
            className="w-full py-3 px-4 bg-[#14261C] hover:bg-stone-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
          >
            Entrar com conta Google
          </button>
        </div>
      </div>
    );
  }

  if (!isStaff) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-4">
          <h1 className="font-serif text-2xl font-semibold text-[#14261C]">Acesso restrito</h1>
          <p className="text-sm text-stone-600">
            A conta <strong className="font-mono">{user.email}</strong> não possui permissão de
            equipe cadastrada. Solicite ao administrador que adicione seu e-mail em Usuários e
            Permissões.
          </p>
          <button
            type="button"
            onClick={logout}
            className="px-5 py-2.5 border border-stone-300 rounded-lg text-xs font-semibold text-stone-700 cursor-pointer"
          >
            Sair desta conta
          </button>
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    allowed: boolean;
  }> = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard, allowed: true },
    { id: 'orders', label: 'Pedidos', icon: ShoppingBag, allowed: true },
    { id: 'products', label: 'Produtos', icon: Package, allowed: isManagerOrAdmin },
    { id: 'inventory', label: 'Estoque', icon: Boxes, allowed: isManagerOrAdmin },
    { id: 'customers', label: 'Clientes', icon: Users, allowed: true },
    { id: 'reports', label: 'Relatórios', icon: BarChart3, allowed: isManagerOrAdmin },
    { id: 'users', label: 'Usuários & Backup', icon: ShieldCheck, allowed: isAdmin },
    { id: 'settings', label: 'Configurações', icon: Settings, allowed: isAdmin },
  ];

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedInitialDatabase();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {isAdmin && isUsingStarterFallback && (
        <div className="mb-6 bg-[#EEF4F1] border border-[#1E6B52]/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-[#1E6B52] shrink-0 mt-0.5" />
            <div className="text-xs text-[#14261C] space-y-0.5">
              <p className="font-semibold">
                Banco de dados inicial pronto para gravação
              </p>
              <p className="text-stone-600">
                Grave o catálogo demonstrativo (11 categorias, marcas, 12 produtos e configurações)
                no Firestore para editar, controlar estoque e personalizar tudo livremente.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeed}
            className="px-4 py-2.5 bg-[#1E6B52] hover:bg-[#16523E] text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            {seeding ? 'Gravando...' : 'Gravar catálogo inicial no banco'}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar */}
        <aside className="lg:col-span-3 bg-white border border-stone-200 rounded-2xl p-4 space-y-4">
          <div className="px-2 pb-3 border-b border-stone-100">
            <p className="text-xs font-semibold text-[#14261C] truncate">
              {user.displayName || user.email}
            </p>
            <p className="text-[11px] text-[#1E6B52] font-medium mt-0.5">
              {role && role !== 'customer' ? ROLE_LABELS[role] : 'Equipe'}
            </p>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {navItems
              .filter((item) => item.allowed)
              .map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`px-3 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer text-left ${
                      active
                        ? 'bg-[#14261C] text-white'
                        : 'text-stone-600 hover:bg-stone-100 hover:text-[#14261C]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
          </nav>

          <div className="pt-2 border-t border-stone-100">
            <button
              type="button"
              onClick={logout}
              className="w-full px-3 py-2 text-xs font-medium text-stone-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl inline-flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Encerrar sessão</span>
            </button>
          </div>
        </aside>

        {/* Main Admin Content */}
        <main className="lg:col-span-9 min-w-0">
          {activeTab === 'overview' && (
            <AdminOverview
              orders={orders}
              onGoToOrders={(status = 'all') => {
                setOrderStatusFilter(status);
                setActiveTab('orders');
              }}
              onGoToInventory={() => setActiveTab('inventory')}
            />
          )}
          {activeTab === 'orders' && (
            <AdminOrders orders={orders} initialStatusFilter={orderStatusFilter} />
          )}
          {activeTab === 'products' && isManagerOrAdmin && <AdminProducts />}
          {activeTab === 'inventory' && isManagerOrAdmin && (
            <AdminInventory movements={movements} />
          )}
          {activeTab === 'customers' && <AdminCustomers customers={customers} orders={orders} />}
          {activeTab === 'reports' && isManagerOrAdmin && <AdminReports orders={orders} />}
          {activeTab === 'users' && isAdmin && (
            <AdminUsersAndSettings
              mode="users"
              staffUsers={staffUsers}
              auditLogs={auditLogs}
              orders={orders}
              customers={customers}
              movements={movements}
            />
          )}
          {activeTab === 'settings' && isAdmin && (
            <AdminUsersAndSettings
              mode="settings"
              staffUsers={staffUsers}
              auditLogs={auditLogs}
              orders={orders}
              customers={customers}
              movements={movements}
            />
          )}
        </main>
      </div>
    </div>
  );
};
