import React, { useState } from 'react';
import { Button, Input } from '@workspace/ui-components';
import { AuthSessionResponse } from '@workspace/shared-types';
import { apiRequest } from '../../services/api';
import { useAuthStore } from '../../stores/auth.store';

export interface LoginPageProps {
  onNavigate: (view: string, data?: Record<string, unknown>) => void;
  onSuccess: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onNavigate, onSuccess }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const setSession = useAuthStore((s) => s.setSession);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }

    try {
      setIsLoading(true);
      const res = await apiRequest<AuthSessionResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setSession(res.token, res.user);
      onSuccess();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed';
      setError(msg);
      if (msg.includes('verify your email') || msg.includes('Email not verified')) {
        setTimeout(() => onNavigate('verify', { email }), 1200);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = () => {
    window.location.href = '/api/auth/google';
  };

  return (
    <section id="v-login">
      <h1>Sign in</h1>
      <p className="sub">Welcome back. Enter your details to continue.</p>

      <form onSubmit={handleSubmit} noValidate>
        <Input
          label="Email"
          id="lEmail"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <div className="field">
          <label htmlFor="lPass">Password</label>
          <input
            id="lPass"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button
            type="button"
            className="link forgot"
            onClick={() => onNavigate('forgot')}
          >
            Forgot password?
          </button>
        </div>

        <Button fullWidth isLoading={isLoading} type="submit">
          Sign in
        </Button>

        {error && <p className="msg err" role="alert">{error}</p>}
      </form>

      <div className="or">
        <span>or</span>
      </div>

      <Button
        variant="ghost"
        fullWidth
        onClick={handleGoogleLogin}
        icon={<b className="g">G</b>}
      >
        Continue with Google
      </Button>

      <Button
        variant="ghost"
        fullWidth
        onClick={async () => {
          setEmail('demo@assistant.local');
          setPassword('DemoPass123!');
          try {
            setIsLoading(true);
            setError('');
            const res = await apiRequest<AuthSessionResponse>('/auth/login', {
              method: 'POST',
              body: JSON.stringify({ email: 'demo@assistant.local', password: 'DemoPass123!' }),
            });
            setSession(res.token, res.user);
            onSuccess();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Login failed');
          } finally {
            setIsLoading(false);
          }
        }}
        isLoading={isLoading}
      >
        Use default account (demo)
      </Button>

      <p className="switch">
        New here?{' '}
        <button
          className="link"
          type="button"
          onClick={() => onNavigate('register')}
        >
          Create an account
        </button>
      </p>
    </section>
  );
};

export default LoginPage;
