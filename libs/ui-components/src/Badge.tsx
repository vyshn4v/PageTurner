import React from 'react';
import './Badge.css';

export type BadgeVariant = 'COMPLETED' | 'PROCESSING' | 'FAILED' | 'UPLOADING';

export interface BadgeProps {
  variant: BadgeVariant;
  text?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  variant,
  text
}) => {
  const getBadgeClass = () => {
    switch (variant) {
      case 'COMPLETED':
        return 'badge b-done';
      case 'PROCESSING':
        return 'badge b-proc';
      case 'FAILED':
        return 'badge b-fail';
      case 'UPLOADING':
      default:
        return 'badge ext';
    }
  };

  const defaultText = {
    COMPLETED: 'Completed',
    PROCESSING: 'Processing',
    FAILED: 'Failed',
    UPLOADING: 'Uploading'
  }[variant];

  return (
    <span className={getBadgeClass()}>
      {text || defaultText}
    </span>
  );
};
