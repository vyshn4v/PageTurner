import React from 'react';
import './Button.css';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'ghost' | 'danger' | 'outline';
  fullWidth?: boolean;
  isLoading?: boolean;
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  fullWidth = false,
  isLoading = false,
  icon,
  className = '',
  disabled,
  ...props
}) => {
  const getVariantClass = () => {
    switch (variant) {
      case 'ghost':
        return 'btn ghost';
      case 'danger':
        return 'btn danger';
      case 'outline':
        return 'btn ghost';
      case 'primary':
      default:
        return 'btn';
    }
  };

  const classes = [
    getVariantClass(),
    fullWidth ? 'full' : '',
    className
  ].filter(Boolean).join(' ');

  return (
    <button
      className={classes}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <span className="btn-loading-wrap">
          <span className="btn-spinner" />
          <span>Loading...</span>
        </span>
      ) : (
        <>
          {icon && <span className="btn-icon-wrap">{icon}</span>}
          {children}
        </>
      )}
    </button>
  );
};
