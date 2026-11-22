import React from 'react';

export interface ProgressBarProps {
  progress: number; // 0 to 100
  label?: string;
  showPercentage?: boolean;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  progress,
  label,
  showPercentage = true,
}) => {
  const clamped = Math.min(100, Math.max(0, Math.round(progress)));

  return (
    <div style={{ display: 'flex', alignItems: 'center', width: '100%', gap: '8px' }}>
      {label && <span>{label}</span>}
      <div className="bar" role="progressbar" aria-valuenow={clamped} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ width: `${clamped}%` }} />
      </div>
      {showPercentage && <span style={{ fontSize: '12px', minWidth: '36px', textAlign: 'right' }}>{clamped}%</span>}
    </div>
  );
};
