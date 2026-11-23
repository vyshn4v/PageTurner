import React, { useState } from 'react';
import { Card, Button, Input } from '@workspace/ui-components';
import { useAuthStore } from '../../stores/auth.store';
import { apiRequest } from '../../services/api';
import './ProfilePage.css';

export interface ProfilePageProps {
  onSignOut: () => void;
  showToast: (msg: string, kind?: string) => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({ onSignOut, showToast }) => {
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);

  const [username, setUsername] = useState(user?.username || '');
  const [isUpdatingUser, setIsUpdatingUser] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwMsg, setPwMsg] = useState({ text: '', isError: false });
  const [isUpdatingPw, setIsUpdatingPw] = useState(false);

  const handleUpdateUsername = async () => {
    if (!username.trim()) return;
    try {
      setIsUpdatingUser(true);
      await apiRequest('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ username: username.trim() }),
      });
      updateUser({ username: username.trim() });
      showToast('Username updated', 'ok');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update username', 'err');
    } finally {
      setIsUpdatingUser(false);
    }
  };

  const handleChangePassword = async () => {
    setPwMsg({ text: '', isError: false });

    if (!currentPassword) {
      setPwMsg({ text: 'Enter your current password.', isError: true });
      return;
    }
    if (newPassword.length < 8) {
      setPwMsg({ text: 'New password must be at least 8 characters.', isError: true });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMsg({ text: "Passwords don't match.", isError: true });
      return;
    }

    try {
      setIsUpdatingPw(true);
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      setPwMsg({ text: 'Password updated.', isError: false });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated successfully', 'ok');
    } catch (err) {
      setPwMsg({
        text: err instanceof Error ? err.message : 'Failed to update password',
        isError: true,
      });
    } finally {
      setIsUpdatingPw(false);
    }
  };

  return (
    <section className="page active" id="page-profile">
      <h1>Profile</h1>
      <p className="sub">Manage your account details.</p>

      {/* Account Card */}
      <Card
        title="Account"
        headerAction={
          <Button variant="ghost" onClick={onSignOut}>
            Sign out
          </Button>
        }
      >
        <div className="profile-grid">
          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" readOnly value={user?.email || ''} />
            <span className="hint">Email can't be changed.</span>
          </div>

          <div className="field">
            <label htmlFor="username">Username</label>
            <input
              id="username"
              disabled={isUpdatingUser}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onBlur={handleUpdateUsername}
            />
          </div>
        </div>
      </Card>

      {/* Change Password Card */}
      <Card title="Change password">
        <div className="profile-grid">
          <Input
            label="Current password"
            id="cur"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
          <div />

          <Input
            label="New password"
            id="np"
            type="password"
            hint="At least 8 characters."
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />

          <Input
            label="Confirm new password"
            id="cp"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </div>

        <Button
          onClick={handleChangePassword}
          isLoading={isUpdatingPw}
        >
          Update password
        </Button>

        {pwMsg.text && (
          <p className={`msg ${pwMsg.isError ? 'err' : 'ok'}`} role="status">
            {pwMsg.text}
          </p>
        )}
      </Card>
    </section>
  );
};

export default ProfilePage;
