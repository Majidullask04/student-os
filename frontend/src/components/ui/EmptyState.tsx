import React from 'react';
import {
  Basket,
  Drawer,
  Plot,
  Query,
} from '@lucasmarkes/hairline/react';

type FigureName = 'basket' | 'drawer' | 'plot' | 'query';

const FIGURES = {
  basket: Basket,
  drawer: Drawer,
  plot: Plot,
  query: Query,
};

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  figure?: FigureName;
  plate?: 'surface' | 'canvas' | 'well';
  compact?: boolean;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  action,
  figure = 'drawer',
  plate = 'surface',
  compact = false,
}) => {
  const Figure = FIGURES[figure];
  const plateClass =
    plate === 'canvas' ? 'hairline-plate--canvas' : plate === 'well' ? 'hairline-plate--well' : '';

  return (
    <div
      className={`flex flex-col items-center justify-center rounded-lg border border-line bg-surface text-center ${
        compact ? 'px-4 py-6' : 'px-6 py-10'
      }`}
    >
      <Figure
        className={`hairline-plate ${plateClass} ${compact ? 'max-w-[160px]' : 'max-w-[220px]'}`}
        intensity={0.55}
        aria-hidden="true"
      />
      <h3 className="mt-4 text-[14px] font-semibold text-ink">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-[12px] leading-relaxed text-ink-soft">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};
