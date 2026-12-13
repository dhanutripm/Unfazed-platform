
import { useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { Navbar, Footer } from '../components/common';

const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    setError('');

    try {
      const response = await axios.post(
        `${API}/auth/forgot-password`,
        { email }
      );

      setMessage(response.data.message);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Unable to send reset email. Please try again.'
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
            A fresh start
            <br />
            <em>begins here.</em>
          </h1>
          <p>
            It happens. We'll help you get back into your
            Unfazed workspace.
          </p>
        </div>

        <form className="auth-card" onSubmit={submit}>
          <span className="eyebrow">ACCOUNT RECOVERY</span>

          <h2>Forgot your password?</h2>

          <p>
            Enter your registered email address and we'll
            send you a password reset link.
          </p>

          <label>
            Email address
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </label>

          {message && <p>{message}</p>}
          {error && <p className="error">{error}</p>}

          <button className="btn dark full" disabled={busy}>
            {busy ? 'Sending...' : 'Send reset link ↗'}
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
