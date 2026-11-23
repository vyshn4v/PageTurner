import React from 'react';
import './AuthLayout.css';

export interface AuthLayoutProps {
  children: React.ReactNode;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({ children }) => {
  return (
    <div className="auth" id="auth">
      <div className="auth-side">
        <div className="brand">
          <i>D</i>
          <span>Doc Assistant</span>
        </div>
        <div>
          <h2>Ask questions about your own documents.</h2>
          <p>
            Upload a file, wait for it to be processed, then chat with it. Your
            documents stay private to your account.
          </p>
        </div>
      </div>
      <div className="auth-main">
        <div className="auth-box">
          {children}
        </div>
      </div>
    </div>
  );
};
