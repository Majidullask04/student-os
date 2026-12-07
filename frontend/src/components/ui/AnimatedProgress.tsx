import React from 'react';

interface AnimatedProgressProps {
  value: number; // 0 to 100
  max?: number;
  label?: string;
  showPercentage?: boolean;
  showLabel?: boolean;
  height?: string;
  color?: 'indigo' | 'emerald' | 'blue' | 'purple' | 'amber';
  size?: 'sm' | 'md' | 'lg';
  animated?: boolean;
}

const FILLS: Record<NonNullable<AnimatedProgressProps['color']>, string> = {
  indigo: 'bg-accent',
  emerald: 'bg-success',
  blue: 'bg-info',
  purple: 'bg-accent',
  amber: 'bg-warning',
};

const HEIGHTS: Record<NonNullable<AnimatedProgressProps['size']>, string> = {
  sm: 'h-1',
  md: 'h-1.5',
  lg: 'h-2',
};

export const AnimatedProgress: React.FC<AnimatedProgressProps> = ({
  value,
  max = 100,
  label,
  showPercentage = true,
  showLabel,
  height,
  color = 'indigo',
  size = 'md',
}) => {
  const percentage = Math.min(100, Math.max(0, Math.round((value / max) * 100)));

  return (
    <div className="w-full space-y-1.5">
      {(label || showPercentage) && (
        <div className="flex items-center justify-between gap-3 text-[11px]">
          {label && <span className="truncate font-medium text-ink-soft">{label}</span>}
          {showPercentage && (
            <span className="mono shrink-0 font-medium text-ink-muted">{percentage}%</span>
          )}
        </div>
      )}
      <div
        className={`w-full overflow-hidden rounded-full bg-inset ${height || HEIGHTS[size]}`}
        role="progressbar"
        aria-valuenow={percentage}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={showLabel ? label : undefined}
      >
        <div
          className={`h-full w-full origin-left rounded-full transition-transform duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${FILLS[color]}`}
          style={{ transform: `scaleX(${percentage / 100})` }}
        />
      </div>
    </div>
  );
};
