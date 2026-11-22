import React from 'react';

export interface PageLoaderProps {
  message?: string;
}

export const PageLoader: React.FC<PageLoaderProps> = ({
  message = 'Loading...'
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '300px', width: '100%', gap: '16px', color: 'var(--muted)' }}>
      <div style={{
        width: '36px',
        height: '36px',
        border: '3px solid var(--line)',
        borderTopColor: 'var(--blue)',
        borderRadius: '50%',
        animation: 'spin 0.8s linear infinite'
      }} />
      <span style={{ fontSize: '13px' }}>{message}</span>
    </div>
  );
};
