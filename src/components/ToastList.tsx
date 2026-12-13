import React from 'react';
import { Check, AlertTriangle, Info, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'warning' | 'info';
}

interface ToastListProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastList: React.FC<ToastListProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 sm:bottom-auto sm:top-4 right-4 z-[140] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const tone =
          t.type === 'success'
            ? 'bg-emerald-700 text-white'
            : t.type === 'error'
            ? 'bg-rose-700 text-white'
            : t.type === 'warning'
            ? 'bg-amber-700 text-white'
            : 'bg-slate-900 text-white';

        const Icon =
          t.type === 'success'
            ? Check
            : t.type === 'error' || t.type === 'warning'
            ? AlertTriangle
            : Info;

        return (
          <div
            key={t.id}
            role="status"
            className={`${tone} pointer-events-auto rounded-xl px-4 py-3 shadow-lg flex items-center justify-between gap-3 text-xs font-semibold`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Icon className="w-4 h-4 shrink-0" />
              <span className="leading-snug">{t.message}</span>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Đóng thông báo"
              className="p-1 rounded-lg hover:bg-white/15 transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
