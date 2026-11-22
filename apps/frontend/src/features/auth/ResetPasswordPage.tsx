import React, { useState } from 'react';
import { Button, Input } from '@workspace/ui-components';
import { apiRequest } from '../../services/api';

export interface ForgotPasswordPageProps {
  onNavigate: (view: string, data?: Record<string, unknown>) => void;
}

export const ForgotPasswordPage: React.FC<ForgotPasswordPageProps> = ({ onNavigate }) => {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError('Enter a valid email address.');
      return;
    }

    try {
      setIsLoading(true);
      await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      onNavigate('reset', { email: email.trim() });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section id="v-forgot">
      <h1>Reset your password</h1>
      <p className="sub">Enter your email and we will send you a 6-digit code.</p>

      <form onSubmit={handleSubmit} noValidate>
        <Input
          label="Email"
          id="fEmail"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <Button fullWidth isLoading={isLoading} type="submit">
          Send reset code
        </Button>

        {error && <p className="msg err" role="alert">{error}</p>}
      </form>

      <p className="switch">
        <button
          className="link"
          type="button"
          onClick={() => onNavigate('login')}
        >
          Back to sign in
        </button>
      </p>
    </section>
  );
};

export default ForgotPasswordPage;
