import React from 'react';
import './Card.css';

export interface CardProps {
  title?: React.ReactNode;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const Card: React.FC<CardProps> = ({
  title,
  headerAction,
  children,
  className = ''
}) => {
  return (
    <div className={`card ${className}`}>
      {title && (
        <div className="card-head">
          <span>{title}</span>
          {headerAction && <div>{headerAction}</div>}
        </div>
      )}
      <div className="card-body">
        {children}
      </div>
    </div>
  );
};
