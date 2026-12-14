
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Navbar, Footer } from '../components/common';
import { useAuth } from '../context/AuthContext';

function PasswordToggle({ visible, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={visible ? 'Hide password' : 'Show password'}
      title={visible ? 'Hide password' : 'Show password'}
      style={{
        position: 'absolute',
        right: '12px',
        top: '50%',
        transform: 'translateY(-50%)',
        border: 'none',
        background: 'transparent',
        cursor: 'pointer',
        color: '#777',
        padding: '5px',
        display: 'flex',
        alignItems: 'center'
      }}
    >
      {visible ? (
        <svg width="21" height="21" viewBox="0 0 24 24"
          fill="none" stroke="currentColor" strokeWidth="1.8"
          strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 3l18 18" />
          <path d="M10.6 10.6a2 2 0 002.8 2.8" />
          <path d="M9.9 5.2A10.8 10.8 0 0112 5c5 0 8.5 4.59.5 7-.4 1-1.1 2-2 2.9" />
          <path d="M6.2 6.2C3.9 7.7 2.7 10 2.5 12c1 2.5 4.5 7 9.5 7 1.2 0 2.3-.3 3.3-.7" />
        </svg>
      ) : (
        <svg width="21" height="21" viewBox="0 0 24 24"
          fill="none" stroke="currentColor" strokeWidth="1.8"
          strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      )}
    </button>
  );
}

export default function Auth({ mode = 'login' }) {
  const { login } = useAuth();
  const nav = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: ''
  });

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const register = mode === 'register';
  const alreadyRegistered =
    register && error === 'Email already registered';

  const submit = async (e) => {
    e.preventDefault();
    setError('');

    const name = form.name.trim();
    const email = form.email.trim().toLowerCase();
    const password = form.password;

    if (register && (!name || name.length > 80)) {
      setError('Name must be between 1 and 80 characters.');
      return;
    }

    if (!email || email.length > 254) {
      setError('Please enter a valid email address.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (password.length < 8 || password.length > 128) {
      setError('Password must be between 8 and 128 characters.');
      return;
    }

    setBusy(true);

    try {
      await login(
        {
          ...(register ? { name } : {}),
          email,
          password
        },
        register ? 'register' : 'login'
      );

      nav('/dashboard');
    } catch (err) {
      const message = err.response?.data?.message;

      if (register && err.response?.status === 409) {
        setError('Email already registered');
      } else {
        setError(
          message || 'Unable to continue. Check your API connection.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Navbar />

      <main className="auth-wrap">
        <div className="auth-art">
          <span>UNFAZED / PRACTICE</span>

          <h1>
            Make room
            <br />
            <em>for meaningful</em>
            <br />
            work.
          </h1>

          <p>
            A calmer way to care for your practice and
            the people who trust you.
          </p>
        </div>

        <form className="auth-card" onSubmit={submit}>
          <span className="eyebrow">THERAPIST WORKSPACE</span>

          <h2>
            {register ? 'Create your account' : 'Welcome back.'}
          </h2>

          <p>
            {register
              ? 'Start building your practice on Unfazed.'
              : 'Log in to manage your practice.'}
          </p>

          {register && (
            <label>
              Full name
              <input
                type="text"
                required
                maxLength={80}
                value={form.name}
                onChange={(e) =>
                  setForm({ ...form, name: e.target.value })
                }
                placeholder="Dr. your name"
                autoComplete="name"
              />
            </label>
          )}

          <label>
            Email address
            <input
              type="email"
              required
              maxLength={254}
              value={form.email}
              onChange={(e) =>
                setForm({ ...form, email: e.target.value })
              }
              placeholder="you@example.com"
              autoComplete="email"
            />
          </label>

          <label>
            Password

            <div style={{ position: 'relative' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                minLength={8}
                maxLength={128}
                required
                value={form.password}
                onChange={(e) =>
                  setForm({ ...form, password: e.target.value })
                }
                placeholder="At least 8 characters"
                autoComplete={
                  register ? 'new-password' : 'current-password'
                }
                style={{ paddingRight: '45px' }}
              />

              <PasswordToggle
                visible={showPassword}
                onClick={() => setShowPassword(!showPassword)}
              />
            </div>
          </label>

          {!register && (
            <div style={{ textAlign: 'right', marginTop: '-8px' }}>
              <Link
                to="/forgot-password"
                style={{
                  color: 'inherit',
                  fontSize: '13px',
                  textDecoration: 'underline'
                }}
              >
                Forgot password?
              </Link>
            </div>
          )}

          {error && (
            <div
              role="alert"
              style={{
                padding: '12px',
                borderRadius: '8px',
                background: alreadyRegistered ? '#FFF3F1' : '#FCECEC',
                color: '#8B4545',
                fontSize: '14px'
              }}
            >
              {alreadyRegistered ? (
                <>
                  <strong>Account already registered.</strong>
                  <p style={{ margin: '5px 0 0' }}>
                    This email already has an account. Please log in
                    using your registered email.
                  </p>
                  <Link
                    to="/login"
                    style={{
                      display: 'inline-block',
                      marginTop: '8px',
                      fontWeight: 600,
                      color: '#343039'
                    }}
                  >
                    Log in ↗
                  </Link>
                </>
              ) : error}
            </div>
          )}

          <button className="btn dark full" disabled={busy}>
            {busy
              ? 'Please wait…'
              : register
                ? 'Create account ↗'
                : 'Log in ↗'}
          </button>

          <p className="auth-switch">
            {register
              ? 'Already have an account?'
              : 'New to Unfazed?'}{' '}

            <Link to={register ? '/login' : '/register'}>
              {register ? 'Log in' : 'Create an account'}
            </Link>
          </p>
        </form>
      </main>

      <Footer />
    </>
  );
}
