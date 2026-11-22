import React, { useState } from 'react';
import { Button, Input } from '@workspace/ui-components';
import { apiRequest } from '../../services/api';

export interface RegisterPageProps {
  onNavigate: (view: string, data?: Record<string, unknown>) => void;
}

export const RegisterPage: React.FC<RegisterPageProps> = ({ onNavigate }) => {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (username.trim().length < 3) {
      setError('Username must be at least 3 characters.');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }

    try {
      setIsLoading(true);
      await apiRequest('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          username: username.trim(),
          email: email.trim(),
          password,
          confirmPassword,
        }),
      });
      onNavigate('verify', { email: email.trim(), username: username.trim() });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section id="v-register">
      <h1>Create your account</h1>
      <p className="sub">It takes less than a minute.</p>

      <form onSubmit={handleSubmit} noValidate>
        <Input
          label="Username"
          id="rUser"
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />

        <Input
          label="Email"
          id="rEmail"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <Input
          label="Password"
          id="rPass"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <Input
          label="Confirm password"
          id="rConf"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />

        <Button fullWidth isLoading={isLoading} type="submit">
          Create account
        </Button>

        {error && <p className="msg err" role="alert">{error}</p>}
      </form>

      <p className="switch">
        Already have an account?{' '}
        <button
          className="link"
          type="button"
          onClick={() => onNavigate('login')}
        >
          Sign in
        </button>
      </p>
    </section>
  );
};

export default RegisterPage;
