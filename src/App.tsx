import { useCallback, useMemo, useState } from 'react';
import { CustomerWebPortal } from './components/CustomerWebPortal';
import { GasConnectionModal } from './components/GasConnectionModal';
import { ToastList, type ToastItem } from './components/ToastList';

function parsePortalParams(): {
  query: string;
  type?: 'customer' | 'family';
} {
  if (typeof window === 'undefined') {
    return { query: '' };
  }
  const params = new URLSearchParams(window.location.search);
  const kh = params.get('kh');
  const gd = params.get('gd');
  if (kh) return { query: kh.trim(), type: 'customer' };
  if (gd) return { query: gd.trim(), type: 'family' };

  const path = window.location.pathname;
  if (path === '/pay' || path.startsWith('/pay/')) {
    const slug = path.replace(/^\/pay\/?/, '').trim();
    return {
      query: decodeURIComponent(slug),
      type: slug ? 'customer' : undefined,
    };
  }
  return { query: '' };
}

export default function App() {
  const initial = useMemo(() => parsePortalParams(), []);
  const [gasModalOpen, setGasModalOpen] = useState(false);
  const [reloadTrigger, setReloadTrigger] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback(
    (message: string, type: ToastItem['type'] = 'info') => {
      const id = String(Date.now() + Math.random());
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3400);
    },
    []
  );

  return (
    <>
      <ToastList
        toasts={toasts}
        onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))}
      />
      <CustomerWebPortal
        initialQuery={initial.query}
        initialType={initial.type}
        reloadTrigger={reloadTrigger}
        onOpenGasSetup={() => setGasModalOpen(true)}
        onNotify={notify}
      />
      <GasConnectionModal
        open={gasModalOpen}
        onClose={() => setGasModalOpen(false)}
        onConfigUpdated={() => setReloadTrigger((n) => n + 1)}
        onNotify={notify}
      />
    </>
  );
}
