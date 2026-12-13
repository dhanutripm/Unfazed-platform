
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function Navbar() {
  const { therapist, logout } = useAuth();

  return (
    <header className="nav">
      <Link className="brand" to="/">
        unfazed<span>.</span>
      </Link>

      <nav>
        <a href="/#how">How it works</a>
        <a href="/#services">Services</a>
        <a href="/#therapists">Therapists</a>
        <a href="/#pricing">Pricing</a>
      </nav>

      <div className="nav-actions">
        {therapist ? (
          <>
            <Link className="text-link" to="/dashboard">
              Dashboard
            </Link>

            <button className="btn small dark" onClick={logout}>
              Sign out
            </button>
          </>
        ) : (
          <>
            <Link className="text-link" to="/login">
              Log in
            </Link>

            <Link className="btn small dark" to="/register">
              For Therapists
            </Link>
          </>
        )}
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div>
        <Link className="brand light" to="/">
          unfazed<span>.</span>
        </Link>

        <p>
          Built for people ready to understand their patterns and make meaningful change.
        </p>
      </div>

      <div>
        <b>Explore</b>
        <a href="/#services">Services</a>
        <a href="/#how">How it works</a>
        <a href="/#pricing">Pricing</a>
      </div>

      <div>
        <b>Support</b>
        <a href="mailto:contact@unfazed.in">Contact</a>
        <Link to="/register">For Therapists</Link>
        <a href="/#faq">FAQs</a>
      </div>

      <small>
        © {new Date().getFullYear()} Unfazed. Demo project inspired by the public website.
      </small>
    </footer>
  );
}

export function Protected({ children }) {
  const { therapist, loading } = useAuth();

  if (loading) {
    return <p>Checking your session...</p>;
  }

  if (!therapist) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

export function SectionTitle({ eyebrow, title, copy }) {
  return (
    <div className="section-title">
      <span>{eyebrow}</span>
      <h2>{title}</h2>
      {copy && <p>{copy}</p>}
    </div>
  );
}
