import React from 'react';
import './PageLoader.css';

export interface PageLoaderProps {
  message?: string;
}

export const PageLoader: React.FC<PageLoaderProps> = ({
  message = 'Loading...'
}) => {
  return (
    <div className="page-loader">
      <div className="page-loader-spinner" />
      <span className="page-loader-msg">{message}</span>
    </div>
  );
};
