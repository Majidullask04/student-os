import React from 'react';
import { LucideIcon } from 'lucide-react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  description?: string;
  badge?: string;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
  metrics?: { label: string; value: string | number; change?: string; color?: string }[];
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  description,
  badge,
  icon: Icon,
  actions,
  breadcrumbs,
  metrics,
}) => {
  const displaySubtitle = subtitle || description;

  return (
    <div className="mb-6">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav
          aria-label="Breadcrumb"
          className="mb-2 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-muted"
        >
          {breadcrumbs.map((crumb, index) => (
            <React.Fragment key={`${crumb.label}-${index}`}>
              {index > 0 && <span className="text-ink-muted/60">/</span>}
              <span
                className={
                  index === breadcrumbs.length - 1
                    ? 'font-medium text-ink'
                    : 'text-ink-muted'
                }
              >
                {crumb.label}
              </span>
            </React.Fragment>
          ))}
        </nav>
      )}

      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div className="flex min-w-0 items-start gap-3">
          {Icon && (
            <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-md border border-line bg-surface text-accent">
              <Icon className="h-5 w-5" strokeWidth={1.75} />
            </span>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[24px] font-semibold leading-tight text-ink sm:text-[27px]">
                {title}
              </h1>
              {badge && <span className="badge">{badge}</span>}
            </div>
            {displaySubtitle && (
              <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-ink-soft">
                {displaySubtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {metrics && metrics.length > 0 && (
            <div className="flex items-stretch divide-x divide-line rounded-md border border-line bg-surface">
              {metrics.map((metric, index) => (
                <div key={`${metric.label}-${index}`} className="px-3 py-1.5">
                  <span className="block text-[10px] font-medium text-ink-muted">
                    {metric.label}
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    <span className="mono text-[12px] font-semibold text-ink">
                      {metric.value}
                    </span>
                    {metric.change && (
                      <span className="text-[10px] font-medium text-success">
                        {metric.change}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      </div>
    </div>
  );
};
