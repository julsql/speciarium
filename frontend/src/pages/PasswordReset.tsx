import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { DoubleFrame, Divider, Logo, Paper } from '../components/atoms';
import { Tokens } from '../design/tokens';
import { Auth } from '../api/auth';
import { apiErrorCode } from '../api/client';

const input: CSSProperties = {
  background: 'transparent', border: 'none', borderBottom: `1px solid ${Tokens.inkMuted}`,
  fontFamily: '"EB Garamond", serif', fontSize: 16, padding: '6px 2px', color: Tokens.ink, outline: 'none',
};
const submit: CSSProperties = {
  marginTop: 6, padding: '10px 16px', background: Tokens.ink, color: Tokens.paperLight,
  border: 'none', cursor: 'pointer', fontFamily: '"EB Garamond", serif', fontSize: 15,
};
const fieldLabel: CSSProperties = {
  fontFamily: '"Cormorant Garamond", serif', fontSize: 13, letterSpacing: 1.2,
  textTransform: 'uppercase', color: Tokens.inkMuted,
};

function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Paper deep style={{
      height: '100%', overflowY: 'auto', display: 'flex', padding: 16,
    }}>
      <DoubleFrame padding={36} style={{ width: 440, maxWidth: '100%', margin: 'auto', background: Tokens.paperLight }}>
        <div style={{ textAlign: 'center' }}>
          <Link to="/" style={{ textDecoration: 'none' }}><Logo size="md" /></Link>
        </div>
        <Divider style={{ margin: '20px 0' }} />
        <h1 style={{ fontFamily: '"Cormorant Garamond", serif', fontSize: 26, margin: '0 0 14px', textAlign: 'center' }}>
          {title}
        </h1>
        {children}
      </DoubleFrame>
    </Paper>
  );
}

function ErrorText({ children }: { children: ReactNode }) {
  return <p role="alert" style={{ color: Tokens.oxblood, fontStyle: 'italic', fontSize: 14, margin: 0 }}>{children}</p>;
}

/** Demande d'un lien de réinitialisation par email. */
export function PageForgotPassword() {
  const { t } = useTranslation('auth');
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await Auth.requestPasswordReset(email);
      setSent(true);
    } catch {
      setError(t('forgotPassword.error'));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <AuthCard title={t('forgotPassword.sent.title')}>
        <p>{t('forgotPassword.sent.text')}</p>
        <Link to="/login" style={{ color: Tokens.forest }}>{t('forgotPassword.sent.backToLogin')}</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={t('forgotPassword.title')}>
      <p style={{ marginTop: 0 }}>{t('forgotPassword.intro')}</p>
      <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={fieldLabel}>{t('forgotPassword.emailLabel')}</span>
          <input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} style={input} />
        </label>
        {error && <ErrorText>{error}</ErrorText>}
        <button type="submit" disabled={busy} style={submit}>{busy ? t('forgotPassword.submitting') : t('forgotPassword.submit')}</button>
      </form>
      <p style={{ marginBottom: 0, fontSize: 14 }}><Link to="/login" style={{ color: Tokens.inkMuted }}>{t('forgotPassword.backToLogin')}</Link></p>
    </AuthCard>
  );
}

type LinkState = 'checking' | 'valid' | 'invalid' | 'done';

/** Saisie du nouveau mot de passe depuis le lien reçu par email. */
export function PageResetPassword() {
  const { t } = useTranslation('auth');
  const { uid = '', token = '' } = useParams();
  const [state, setState] = useState<LinkState>('checking');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Auth.checkPasswordReset(uid, token).then(() => setState('valid')).catch(() => setState('invalid'));
  }, [uid, token]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirmation) {
      setError(t('resetPassword.mismatch'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await Auth.confirmPasswordReset(uid, token, password, confirmation);
      setState('done');
    } catch (err) {
      setError(apiErrorCode(err) ?? t('resetPassword.error'));
    } finally {
      setBusy(false);
    }
  }

  if (state === 'done') {
    return (
      <AuthCard title={t('resetPassword.done.title')}>
        <p>{t('resetPassword.done.text')}</p>
        <Link to="/login" style={{ color: Tokens.forest }}>{t('resetPassword.done.login')}</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={t('resetPassword.title')}>
      {state === 'checking' && <p style={{ fontStyle: 'italic', color: Tokens.inkMuted }}>{t('resetPassword.checking')}</p>}
      {state === 'invalid' && (
        <>
          <p>{t('resetPassword.invalid.text')}</p>
          <Link to="/forgot-password" style={{ color: Tokens.forest }}>{t('resetPassword.invalid.newRequest')}</Link>
        </>
      )}
      {state === 'valid' && (
        <>
          <p style={{ marginTop: 0 }}>{t('resetPassword.intro')}</p>
          <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={fieldLabel}>{t('resetPassword.passwordLabel')}</span>
              <input type="password" required autoFocus autoComplete="new-password" value={password}
                onChange={(e) => setPassword(e.target.value)} style={input} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={fieldLabel}>{t('resetPassword.confirmationLabel')}</span>
              <input type="password" required autoComplete="new-password" value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)} style={input} />
            </label>
            {error && <ErrorText>{error}</ErrorText>}
            <button type="submit" disabled={busy} style={submit}>{t('resetPassword.submit')}</button>
          </form>
        </>
      )}
    </AuthCard>
  );
}
