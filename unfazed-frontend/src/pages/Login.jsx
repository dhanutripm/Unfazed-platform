
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Unable to log in. Please check your details.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={styles.page}>
      <section style={styles.layout}>
        <div style={styles.intro}>
          <span style={styles.eyebrow}>UNFAZED / PRACTICE</span>
          <h1 style={styles.heading}>
            Make room
            <br />
            <em style={styles.emphasis}>for meaningful</em>
            <br />
            work.
          </h1>
          <p style={styles.description}>
            A calmer way to care for your practice and the
            people who trust you.
          </p>
        </div>

        <div style={styles.card}>
          <span style={styles.cardEyebrow}>THERAPIST WORKSPACE</span>

          <h2 style={styles.title}>Welcome back.</h2>
          <p style={styles.subtitle}>
            Log in to manage your practice.
          </p>

          <form onSubmit={handleSubmit}>
            <label style={styles.label}>Email address</label>
            <input
              style={styles.input}
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <label style={styles.label}>Password</label>
            <input
              style={styles.input}
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            {error && (
              <p style={styles.error}>{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              style={styles.button}
            >
              {loading ? 'Logging in...' : 'Log in'}
            </button>
          </form>

          <p style={styles.register}>
            New to Unfazed?{' '}
            <Link to="/register" style={styles.link}>
              Create an account
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}

const styles = {
  page: {
    background: '#efeee8',
    minHeight: '650px',
    padding: '80px 7%',
    display: 'flex',
    alignItems: 'center',
  },
  layout: {
    width: '100%',
    maxWidth: '1230px',
    margin: '0 auto',
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '70px',
    alignItems: 'center',
  },
  intro: {
    padding: '20px 0',
  },
  eyebrow: {
    color: '#ad6548',
    fontSize: '11px',
    letterSpacing: '2px',
    fontWeight: '700',
  },
  heading: {
    color: '#202b25',
    fontFamily: 'Georgia, serif',
    fontSize: 'clamp(44px, 5vw, 68px)',
    lineHeight: 1.05,
    margin: '35px 0 25px',
  },
  emphasis: {
    color: '#ad7057',
    fontWeight: '400',
  },
  description: {
    color: '#737c73',
    fontSize: '17px',
    lineHeight: 1.8,
    maxWidth: '390px',
  },
  card: {
    background: '#fbfaf6',
    padding: '55px 45px',
    boxShadow: '0 15px 45px rgba(35,45,38,0.06)',
  },
  cardEyebrow: {
    color: '#ad6548',
    fontSize: '11px',
    letterSpacing: '2px',
    fontWeight: '700',
  },
  title: {
    fontFamily: 'Georgia, serif',
    fontSize: '42px',
    color: '#202b25',
    margin: '28px 0 10px',
  },
  subtitle: {
    color: '#737c73',
    fontSize: '14px',
    marginBottom: '35px',
  },
  label: {
    display: 'block',
    color: '#303b34',
    fontSize: '13px',
    fontWeight: '500',
    marginBottom: '9px',
  },
  input: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '15px',
    border: '1px solid #d8d9d1',
    background: '#fff',
    marginBottom: '23px',
    fontSize: '14px',
    outlineColor: '#526d5c',
  },
  button: {
    width: '100%',
    padding: '17px',
    background: '#233c31',
    color: '#fff',
    border: 'none',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
    marginTop: '5px',
  },
  error: {
    color: '#b33b35',
    fontSize: '13px',
    marginBottom: '15px',
  },
  register: {
    color: '#737c73',
    fontSize: '13px',
    textAlign: 'center',
    marginTop: '25px',
  },
  link: {
    color: '#a65e43',
    textDecoration: 'underline',
    fontWeight: '600',
  },
};
