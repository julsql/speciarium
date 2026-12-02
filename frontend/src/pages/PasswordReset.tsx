import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DoubleFrame, Divider, Logo, Paper } from '../components/atoms';
import { Tokens } from '../design/tokens';
import { Auth } from '../api/auth';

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
      setError('Envoi impossible, veuillez réessayer.');
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <AuthCard title="Email envoyé">
        <p>Si un compte existe pour cette adresse, vous recevrez un lien de réinitialisation sous peu.</p>
        <Link to="/login" style={{ color: Tokens.forest }}>Retourner à la connexion</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Réinitialisation du mot de passe">
      <p style={{ marginTop: 0 }}>
        Veuillez entrer votre adresse e-mail. Un lien de réinitialisation vous sera envoyé si un compte est
        associé à cette adresse.
      </p>
      <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={fieldLabel}>Adresse email</span>
          <input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} style={input} />
        </label>
        {error && <ErrorText>{error}</ErrorText>}
        <button type="submit" disabled={busy} style={submit}>{busy ? 'envoi…' : 'Envoyer le lien'}</button>
      </form>
      <p style={{ marginBottom: 0, fontSize: 14 }}><Link to="/login" style={{ color: Tokens.inkMuted }}>← connexion</Link></p>
    </AuthCard>
  );
}

type LinkState = 'checking' | 'valid' | 'invalid' | 'done';

/** Saisie du nouveau mot de passe depuis le lien reçu par email. */
export function PageResetPassword() {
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
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await Auth.confirmPasswordReset(uid, token, password, confirmation);
      setState('done');
    } catch (err: any) {
      setError(err?.payload?.error ?? 'Réinitialisation impossible.');
    } finally {
      setBusy(false);
    }
  }

  if (state === 'done') {
    return (
      <AuthCard title="Mot de passe réinitialisé">
        <p>Votre mot de passe a été changé avec succès.</p>
        <Link to="/login" style={{ color: Tokens.forest }}>Connexion</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Définir un nouveau mot de passe">
      {state === 'checking' && <p style={{ fontStyle: 'italic', color: Tokens.inkMuted }}>vérification du lien…</p>}
      {state === 'invalid' && (
        <>
          <p>Ce lien de réinitialisation n’est plus valide. Veuillez refaire une demande.</p>
          <Link to="/forgot-password" style={{ color: Tokens.forest }}>Nouvelle demande</Link>
        </>
      )}
      {state === 'valid' && (
        <>
          <p style={{ marginTop: 0 }}>
            Veuillez entrer votre nouveau mot de passe deux fois pour confirmation. Le mot de passe doit être sécurisé.
          </p>
          <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={fieldLabel}>Nouveau mot de passe</span>
              <input type="password" required autoFocus autoComplete="new-password" value={password}
                onChange={(e) => setPassword(e.target.value)} style={input} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={fieldLabel}>Confirmation du mot de passe</span>
              <input type="password" required autoComplete="new-password" value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)} style={input} />
            </label>
            {error && <ErrorText>{error}</ErrorText>}
            <button type="submit" disabled={busy} style={submit}>Réinitialiser le mot de passe</button>
          </form>
        </>
      )}
    </AuthCard>
  );
}
