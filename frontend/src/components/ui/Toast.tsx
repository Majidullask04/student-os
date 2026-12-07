import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';

export type ToastType = 'success' | 'warning' | 'info' | 'error';

export interface ToastMessage {
  id: string;
  title: string;
  message?: string;
  type?: ToastType;
}

interface ToastContextType {
  toast: (options: { title: string; message?: string; type?: ToastType; duration?: number }) => void;
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const STATUS_RULE: Record<ToastType, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  error: 'bg-danger',
  info: 'bg-info',
};

const ICONS: Record<ToastType, React.ReactNode> = {
  success: <CheckCircle2 className="h-4 w-4 text-success" strokeWidth={1.75} />,
  warning: <AlertTriangle className="h-4 w-4 text-warning" strokeWidth={1.75} />,
  error: <XCircle className="h-4 w-4 text-danger" strokeWidth={1.75} />,
  info: <Info className="h-4 w-4 text-info" strokeWidth={1.75} />,
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  useEffect(() => {
    const timersMap = timers.current;
    return () => {
      timersMap.forEach((timer) => clearTimeout(timer));
      timersMap.clear();
    };
  }, []);

  const toast = useCallback(
    ({
      title,
      message,
      type = 'info',
      duration = 4200,
    }: {
      title: string;
      message?: string;
      type?: ToastType;
      duration?: number;
    }) => {
      const id = crypto.randomUUID();
      setToasts((prev) => [...prev.slice(-3), { id, title, message, type }]);
      timers.current.set(
        id,
        setTimeout(() => removeToast(id), duration)
      );
    },
    [removeToast]
  );

  const success = useCallback(
    (title: string, message?: string) => toast({ title, message, type: 'success' }),
    [toast]
  );
  const error = useCallback(
    (title: string, message?: string) => toast({ title, message, type: 'error' }),
    [toast]
  );
  const info = useCallback(
    (title: string, message?: string) => toast({ title, message, type: 'info' }),
    [toast]
  );

  return (
    <ToastContext.Provider value={{ toast, success, error, info }}>
      {children}
      <div
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[min(340px,calc(100vw-32px))] flex-col gap-2"
        role="region"
        aria-label="Notifications"
      >
        {toasts.map((item) => {
          const type = item.type || 'info';
          return (
            <div
              key={item.id}
              role="status"
              className="pointer-events-auto relative flex overflow-hidden rounded-md border border-line bg-surface shadow-[var(--shadow-md)] animate-slide-up"
            >
              <span className={`w-[3px] shrink-0 ${STATUS_RULE[type]}`} aria-hidden="true" />
              <div className="flex flex-1 items-start gap-2.5 px-3 py-2.5">
                <span className="mt-0.5 shrink-0">{ICONS[type]}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-semibold leading-snug text-ink">{item.title}</p>
                  {item.message && (
                    <p className="mt-0.5 text-[11px] leading-snug text-ink-soft">{item.message}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeToast(item.id)}
                  className="btn-icon -mr-1 -mt-1 h-6 w-6 shrink-0"
                  aria-label="Dismiss notification"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    return {
      toast: () => {},
      success: () => {},
      error: () => {},
      info: () => {},
    };
  }
  return context;
};
