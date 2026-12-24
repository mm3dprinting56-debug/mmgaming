import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useAppContext } from '../../context/StoreContext';
import { BrandLogo } from '../../components/common/BrandLogo';
import { Button, Card, Input } from '../../components/admin/ui';

export const AdminLoginPage: React.FC = () => {
  const { store, search, loginAdmin, navigate } = useAppContext();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const passwordChanged = new URLSearchParams(search).get('passwordChanged') === '1';
  const logoutWarning = new URLSearchParams(search).get('logoutWarning') === '1';

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await loginAdmin(username, password);
      setPassword('');
      navigate('/admin');
    } catch (verificationError) {
      setError(
        verificationError instanceof Error
          ? verificationError.message
          : 'Unable to sign in to the admin service.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="admin-shell admin-login-shell">
      <Card className="admin-login-card">
        <div className="mb-6 flex flex-col items-center gap-5 text-center">
          <BrandLogo
            subtitle="Admin portal"
            businessName={store.settings.businessName}
            className="admin-brand"
          />
          <div>
            <h1 className="m-0 text-2xl font-semibold text-[var(--admin-text)]">Admin sign in</h1>
            <p className="mb-0 mt-2 text-sm text-[var(--admin-muted)]">
              Sign in to manage {store.settings.businessName}.
            </p>
          </div>
        </div>

        {passwordChanged && (
          <p
            className="mb-4 rounded-lg border border-green-200 bg-green-50 px-3 py-2.5 text-sm text-green-800"
            role="status"
          >
            Password changed. Sign in again with your new password.
          </p>
        )}
        {logoutWarning && (
          <p
            className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-900"
            role="status"
          >
            This device is signed out, but the server could not confirm revocation. The session expires automatically.
          </p>
        )}

        <form onSubmit={handleSubmit} className="grid gap-4">
          <Input
            id="admin-username"
            label="Username"
            type="text"
            autoComplete="username"
            required
            maxLength={128}
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
          <Input
            id="admin-password"
            label="Password"
            type="password"
            autoComplete="current-password"
            required
            maxLength={256}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />

          {error && (
            <p className="m-0 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800" role="alert">
              {error}
            </p>
          )}

          <Button type="submit" fullWidth loading={submitting} className="mt-1">
            Sign in
          </Button>
        </form>

        <div className="mt-5 border-t border-[var(--admin-border)] pt-4 text-center">
          <Button variant="ghost" onClick={() => navigate('/')}>
            <ArrowLeft size={16} aria-hidden="true" />
            Back to customer website
          </Button>
        </div>
      </Card>
    </div>
  );
};
