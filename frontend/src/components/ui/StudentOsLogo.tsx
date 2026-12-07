import React from 'react';

interface StudentOsLogoProps {
  size?: number;
  className?: string;
  showText?: boolean;
  /** Kept for API compatibility. The mark reads on both light and dark surfaces. */
  theme?: 'dark' | 'light';
}

/**
 * Student OS mark: an evergreen plate with a single continuous "S" path and a
 * terminal node. One shape, one colour, no gradients.
 */
export const StudentOsLogo: React.FC<StudentOsLogoProps> = ({
  size = 32,
  className = '',
  showText = false,
  theme = 'light',
}) => {
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <div
        className="relative shrink-0 grid place-items-center rounded-[8px] bg-accent"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          style={{ width: size * 0.66, height: size * 0.66 }}
        >
          <path
            d="M22.5 11.2c-1.1-1.7-3.1-2.7-5.4-2.7-3.2 0-5.6 1.7-5.6 4.1 0 5.2 11.2 2.9 11.2 8.6 0 2.5-2.4 4.3-5.8 4.3-2.5 0-4.7-1-5.9-2.7"
            stroke="white"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="24.5" cy="9" r="1.6" fill="white" />
        </svg>
      </div>

      {showText && (
        <div className="flex flex-col text-left leading-none">
          <span
            className={`text-[15px] font-semibold tracking-[-0.02em] ${
              theme === 'dark' ? 'text-white' : 'text-ink'
            }`}
          >
            Student OS
          </span>
          <span
            className={`mt-1 text-[10px] font-medium ${
              theme === 'dark' ? 'text-white/55' : 'text-ink-muted'
            }`}
          >
            Academic workspace
          </span>
        </div>
      )}
    </div>
  );
};
