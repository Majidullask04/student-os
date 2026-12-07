import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  ChevronDown,
  Wrench,
  Clock,
  AlertCircle,
  Loader2,
} from 'lucide-react';

export interface ToolCall {
  id?: string;
  toolName: string;
  args?: Record<string, any>;
  resultSummary?: string;
  resultPayload?: any;
  executionTimeMs?: number;
  status?: 'running' | 'completed' | 'failed';
}

interface ToolCallCardProps {
  tool: ToolCall;
  className?: string;
}

export const ToolCallCard: React.FC<ToolCallCardProps> = ({ tool, className = '' }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const status = tool.status || 'completed';

  return (
    <div
      className={`overflow-hidden rounded-md border border-line bg-surface text-[12px] ${className}`}
    >
      <button
        type="button"
        onClick={() => setIsExpanded((open) => !open)}
        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-well/60"
        aria-expanded={isExpanded}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded border border-line bg-well text-ink-soft">
            <Wrench className="h-3 w-3" strokeWidth={1.75} />
          </span>
          <span className="truncate font-mono text-[11px] font-medium text-ink">
            {tool.toolName}
          </span>
          {tool.resultSummary && (
            <span className="hidden truncate text-[11px] text-ink-muted sm:inline">
              {tool.resultSummary}
            </span>
          )}
        </span>

        <span className="flex shrink-0 items-center gap-2">
          {tool.executionTimeMs != null && (
            <span className="hidden items-center gap-1 text-[10px] text-ink-muted sm:flex">
              <Clock className="h-3 w-3" strokeWidth={1.75} />
              <span className="mono">{tool.executionTimeMs}</span> ms
            </span>
          )}
          <span
            className={`badge ${
              status === 'completed'
                ? 'badge-success'
                : status === 'failed'
                  ? 'badge-danger'
                  : 'badge-info'
            }`}
          >
            {status === 'completed' && <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} />}
            {status === 'failed' && <AlertCircle className="h-3 w-3" strokeWidth={1.75} />}
            {status === 'running' && <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />}
            {status === 'running' ? 'Running' : status === 'failed' ? 'Failed' : 'Completed'}
          </span>
          {isExpanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.75} />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.75} />
          )}
        </span>
      </button>

      {isExpanded && (
        <div className="space-y-2.5 border-t border-line px-3 py-3">
          {tool.args && Object.keys(tool.args).length > 0 && (
            <div>
              <span className="mb-1 block text-[10px] font-medium text-ink-muted">
                Inputs
              </span>
              <pre className="max-h-52 overflow-auto rounded border border-line bg-well p-2 font-mono text-[10px] leading-relaxed text-ink-soft">
                {JSON.stringify(tool.args, null, 2)}
              </pre>
            </div>
          )}

          {tool.resultPayload && (
            <div>
              <span className="mb-1 block text-[10px] font-medium text-ink-muted">
                Output
              </span>
              <pre className="max-h-52 overflow-auto rounded border border-line bg-well p-2 font-mono text-[10px] leading-relaxed text-ink-soft">
                {typeof tool.resultPayload === 'string'
                  ? tool.resultPayload
                  : JSON.stringify(tool.resultPayload, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
