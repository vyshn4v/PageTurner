import React, { useState, useEffect } from 'react';
import { Button, Input } from '@workspace/ui-components';
import { apiRequest } from '../../services/api';

export interface ResetPasswordPageProps {
  email: string;
  onNavigate: (view: string) => void;
  showToast: (msg: string, kind?: string) => void;
}

export const ResetPasswordPage: React.FC<ResetPasswordPageProps> = ({
  email,
  onNavigate,
  showToast,
}) => {
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [timeLeft, setTimeLeft] = useState(900); // 15:00 minutes TTL
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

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
      await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setTimeLeft(900);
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
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }

    try {
      setIsLoading(true);
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email,
          code: code.trim(),
          newPassword,
          confirmPassword,
        }),
      });
      showToast('Password updated. Sign in with your new password.', 'ok');
      onNavigate('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section id="v-reset">
      <h1>Choose a new password</h1>
      <p className="sub">
        Enter the code we sent to <b>{email}</b>, then your new password.
      </p>

      <form onSubmit={handleSubmit} noValidate>
        <Input
          label="Reset code"
          id="cCode"
          otp
          inputMode="numeric"
          maxLength={6}
          autoComplete="one-time-code"
          placeholder="000000"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />

        <Input
          label="New password"
          id="cPass"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />

        <Input
          label="Confirm new password"
          id="cConf"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />

        <Button fullWidth isLoading={isLoading} type="submit">
          Reset password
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
          onClick={() => onNavigate('forgot')}
        >
          Back
        </button>
      </p>
    </section>
  );
};

export default ResetPasswordPage;
