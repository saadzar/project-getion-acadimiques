import { LockKeyhole, UserRound } from 'lucide-react';
import { useState } from 'react';
import etigesLogo from '../assets/etiges-logo.png?inline';

export default function LoginPage({ onLogin }) {
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      const result = await window.etigesApi.login({
        username: form.username.trim(),
        password: form.password
      });

      if (!result?.success) {
        setError(result?.message || 'Impossible de se connecter pour le moment.');
        return;
      }

      onLogin(result.user);
    } catch (loginError) {
      setError(loginError?.message || 'Une erreur est survenue pendant la connexion.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-panel">
        <section className="login-brand">
          <div className="login-brand-stack">
            <img
              className="login-brand-logo"
              src={etigesLogo}
              alt="ETIGES"
              width="1330"
              height="391"
            />
            <div className="login-brand-copy">
              <p className="eyebrow">Plateforme officielle</p>
              <h1>ETIGES Notes</h1>
            </div>
          </div>
        </section>

        <section className="login-form-shell">
          <form className="login-form" onSubmit={submit}>
            <div className="login-form-head">
              <h2>Connexion</h2>
              <p className="muted">Identifiez-vous pour accéder à la plateforme administrative ETIGES.</p>
            </div>
            <label>
              <span>Nom d'utilisateur</span>
              <div className="input-with-icon"><UserRound size={18} /><input value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value.replace(/^\s+/, '') })} /></div>
            </label>
            <label>
              <span>Mot de passe</span>
              <div className="input-with-icon"><LockKeyhole size={18} /><input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></div>
            </label>
            {error && <div className="alert error">{error}</div>}
            <button className="primary-button login-submit" disabled={loading}>{loading ? 'Connexion en cours...' : 'Se connecter'}</button>
          </form>
        </section>
      </div>
    </div>
  );
}
