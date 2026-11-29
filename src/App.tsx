import { useState } from 'react';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { Storefront } from './components/Storefront';
import { AuthProvider } from './context/AuthContext';
import { StoreProvider } from './context/StoreContext';

export default function App() {
  const [activeView, setActiveView] = useState<'store' | 'admin'>('store');
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const handleNavigate = (view: 'store' | 'admin', sectionId?: string) => {
    setActiveView(view);
    if (view === 'store' && sectionId) {
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    }
  };

  return (
    <ErrorBoundary>
      <AuthProvider>
        <StoreProvider>
          <div className="min-h-screen bg-[#FAF9F6] text-[#14261C] flex flex-col overflow-x-clip">
            <Header activeView={activeView} onNavigate={handleNavigate} />

            {activeView === 'store' ? <Storefront /> : <AdminDashboard />}

            <CartDrawer onCheckout={() => setCheckoutOpen(true)} />
            <CheckoutModal open={checkoutOpen} onClose={() => setCheckoutOpen(false)} />
          </div>
        </StoreProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
