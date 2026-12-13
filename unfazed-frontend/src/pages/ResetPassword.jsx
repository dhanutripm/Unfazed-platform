
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { Navbar, Footer } from '../components/common';

const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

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
          <path d="M9.9 5.2A10.8 10.8 0 0112 5c5 0 8.5 4.5 9.5 7-.4 1-1.1 2-2 2.9" />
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

export default function ResetPassword() {
  const { token } = useParams();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);

    try {
      const response = await axios.post(
        `${API}/auth/reset-password/${token}`,
        { password }
      );

      setMessage(response.data.message);

      setTimeout(() => {
        navigate('/login');
      }, 2000);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Unable to reset password. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Navbar />

      <main className="auth-wrap">
        <div className="auth-art">
          <span>UNFAZED / ACCOUNT</span>

          <h1>
            A new chapter
            <br />
            <em>starts now.</em>
          </h1>

          <p>
            Create a new password and return to your
            Unfazed workspace.
          </p>
        </div>

        <form className="auth-card" onSubmit={submit}>
          <span className="eyebrow">ACCOUNT RECOVERY</span>

          <h2>Reset your password.</h2>

          <p>Choose a new password for your account.</p>

          <label>
            New password

            <div style={{ position: 'relative' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                style={{ paddingRight: '45px' }}
              />

              <PasswordToggle
                visible={showPassword}
                onClick={() => setShowPassword(!showPassword)}
              />
            </div>
          </label>

          <label>
            Confirm new password

            <div style={{ position: 'relative' }}>
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Enter your password again"
                style={{ paddingRight: '45px' }}
              />

              <PasswordToggle
                visible={showConfirmPassword}
                onClick={() =>
                  setShowConfirmPassword(!showConfirmPassword)
                }
              />
            </div>
          </label>

          {message && <p>{message}</p>}
          {error && <p className="error">{error}</p>}

          <button className="btn dark full" disabled={busy}>
            {busy ? 'Updating...' : 'Update password ↗'}
          </button>

          <p className="auth-switch">
            Remember your password?{' '}
            <Link to="/login">Log in</Link>
          </p>
        </form>
      </main>

      <Footer />
    </>
  );
}
