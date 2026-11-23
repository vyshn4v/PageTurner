import React from 'react';
import './ProgressBar.css';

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
    <div className="prog-wrap">
      {label && <span>{label}</span>}
      <div className="bar" role="progressbar" aria-valuenow={clamped} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ width: `${clamped}%` }} />
      </div>
      {showPercentage && <span className="prog-pct">{clamped}%</span>}
    </div>
  );
};
