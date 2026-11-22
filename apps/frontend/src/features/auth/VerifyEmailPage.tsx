import React, { useState, useEffect } from 'react';
import { Button, Input } from '@workspace/ui-components';
import { AuthSessionResponse } from '@workspace/shared-types';
import { apiRequest } from '../../services/api';
import { useAuthStore } from '../../stores/auth.store';

export interface VerifyEmailPageProps {
  email: string;
  onNavigate: (view: string) => void;
  onSuccess: () => void;
  showToast: (msg: string, kind?: string) => void;
}

export const VerifyEmailPage: React.FC<VerifyEmailPageProps> = ({
  email,
  onNavigate,
  onSuccess,
  showToast,
}) => {
  const [code, setCode] = useState('');
  const [timeLeft, setTimeLeft] = useState(300); // 5:00 minutes TTL
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const setSession = useAuthStore((s) => s.setSession);

  useEffect(() => {
    if (timeLeft <= 0) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [timeLeft]);

  const formatTimer = (seconds: number) => {
    if (seconds <= 0) return 'Code expired.';
    const m = Math.floor(seconds / 60);
    const s = String(seconds % 60).padStart(2, '0');
    return `Code expires in ${m}:${s}.`;
  };

  const handleResend = async () => {
    try {
      await apiRequest('/auth/resend-otp', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setTimeLeft(300);
      setError('');
      showToast('A new code was sent.', 'ok');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend code');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (timeLeft <= 0) {
      setError('This code has expired. Send a new one.');
      return;
    }
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit code.');
      return;
    }

    try {
      setIsLoading(true);
      const res = await apiRequest<AuthSessionResponse>('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email, code: code.trim() }),
      });
      setSession(res.token, res.user);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section id="v-verify">
      <h1>Check your email</h1>
      <p className="sub">
        We sent a 6-digit code to <b>{email}</b>.
      </p>

      <form onSubmit={handleSubmit} noValidate>
        <Input
          label="Verification code"
          id="vCode"
          otp
          inputMode="numeric"
          maxLength={6}
          autoComplete="one-time-code"
          placeholder="000000"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />

        <Button fullWidth isLoading={isLoading} type="submit">
          Verify email
        </Button>

        {error && <p className="msg err" role="alert">{error}</p>}
      </form>

      <p className="switch">
        <span>{formatTimer(timeLeft)}</span>{' '}
        <button className="link" type="button" onClick={handleResend}>
          Send a new code
        </button>
      </p>

      <p className="switch">
        <button
          className="link"
          type="button"
          onClick={() => onNavigate('register')}
        >
          Back
        </button>
      </p>
    </section>
  );
};

export default VerifyEmailPage;
