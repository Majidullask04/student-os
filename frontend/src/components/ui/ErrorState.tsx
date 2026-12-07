import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  compact?: boolean;
}

/** Inline, actionable failure state. Never a toast-only failure. */
export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Could not load this view',
  message,
  onRetry,
  compact = false,
}) => {
  return (
    <div
      className={`rounded-lg border border-danger/20 bg-danger-soft ${
        compact ? 'px-3 py-3' : 'px-4 py-5'
      }`}
      role="alert"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" strokeWidth={1.75} />
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold text-danger">{title}</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-danger/80">
            {message || 'The server did not return a response. Check your connection and try again.'}
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-2 inline-flex h-7 items-center gap-1.5 rounded border border-danger/25 bg-surface px-2.5 text-[11px] font-semibold text-danger transition-colors hover:bg-danger-soft"
            >
              <RefreshCw className="h-3 w-3" strokeWidth={1.75} />
              Retry
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
