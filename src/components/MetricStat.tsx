import React from 'react';

interface MetricStatProps {
  label: string;
  value: string;
  subtext?: string;
  tone?: 'default' | 'positive' | 'warning' | 'danger';
  className?: string;
}

export const MetricStat: React.FC<MetricStatProps> = ({
  label,
  value,
  subtext,
  tone = 'default',
  className = '',
}) => {
  const toneClass =
    tone === 'positive'
      ? 'text-[#15803D]'
      : tone === 'warning'
      ? 'text-[#B45309]'
      : tone === 'danger'
      ? 'text-[#B91C1C]'
      : 'text-[#0F172A]';

  return (
    <div className={`min-w-0 ${className}`}>
      <p className="text-xs font-medium text-[#64748B] truncate">{label}</p>
      <p className={`mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums ${toneClass}`}>
        {value}
      </p>
      {subtext && (
        <p className="mt-1 text-xs text-[#64748B] leading-snug">{subtext}</p>
      )}
    </div>
  );
};
