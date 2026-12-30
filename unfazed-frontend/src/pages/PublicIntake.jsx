import './PublicIntake.css';
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import api from '../api/axiosInstance';

export default function PublicIntake() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const therapistSlug = searchParams.get('therapist') || '';
  const canReturnToTherapist =
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(therapistSlug);

  const [clientName, setClientName] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const [form, setForm] = useState({
    dateOfBirth: '',
    gender: '',
    occupation: '',
    presentingConcern: '',
    personalHistory: '',
    medicalHistory: '',
    additionalInformation: '',
    consentAccepted: false
  });

  useEffect(() => {
    const loadIntake = async () => {
      try {
        const response = await api.get(
          `/public/intake/${token}`
        );

        setClientName(response.data.clientName || '');
      } catch (err) {
        setError(
          err.response?.data?.message ||
          'This intake link is invalid or has expired.'
        );
      } finally {
        setLoading(false);
      }
    };

    loadIntake();
  }, [token]);

  const handleChange = event => {
    const { name, value, type, checked } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleSubmit = async event => {
    event.preventDefault();

    if (!form.consentAccepted) {
      setError('Please accept the digital consent before submitting.');
      return;
    }

    if (!form.presentingConcern.trim()) {
      setError('Please describe what brings you to therapy.');
      return;
    }

    try {
      setSubmitting(true);
      setError('');

      await api.post(`/public/intake/${token}`, form);

      setSuccess(true);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not submit your intake form. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="public-intake-page">
        <div className="public-intake-card">
          <p>Loading your intake form...</p>
        </div>
      </main>
    );
  }

  if (error && !clientName) {
    return (
      <main className="public-intake-page">
        <div className="public-intake-card">
          <h2>Intake link unavailable</h2>
          <p className="public-intake-error">{error}</p>
          <p>Please contact your therapist for a new link.</p>
        </div>
      </main>
    );
  }

  if (success) {
    return (
      <main className="public-intake-page">
        <div className="public-intake-card public-intake-success">
          <div className="public-intake-success-icon">✓</div>
          <span className="public-intake-eyebrow">UNFAZED</span>
          <h1>Thank you, {clientName}.</h1>
          <p>
            Your intake form and digital consent have been
            submitted successfully.
          </p>
          <p>
            Your therapist can now review the information
            before your session.
          </p>

          {canReturnToTherapist && (
            <button
              type="button"
              className="public-intake-submit"
              onClick={() => navigate(`/t/${therapistSlug}`)}
            >
              Return to therapist profile and book a session
            </button>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="public-intake-page">
      <div className="public-intake-card">
        <header className="public-intake-header">
          <span className="public-intake-eyebrow">
            UNFAZED · CLIENT INTAKE
          </span>

          <h1>Welcome, {clientName}.</h1>

          <p>
            Before your first session, please share a little
            information to help your therapist understand
            your needs.
          </p>
        </header>

        <form onSubmit={handleSubmit}>
          <section className="public-intake-section">
            <h2>About you</h2>

            <label>
              Date of birth
              <input
                type="date"
                name="dateOfBirth"
                value={form.dateOfBirth}
                onChange={handleChange}
              />
            </label>

            <label>
              Gender
              <select
                name="gender"
                value={form.gender}
                onChange={handleChange}
              >
                <option value="">Prefer not to say</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Non-binary">Non-binary</option>
                <option value="Other">Other</option>
              </select>
            </label>

            <label>
              Occupation
              <input
                type="text"
                name="occupation"
                value={form.occupation}
                onChange={handleChange}
                placeholder="Your occupation"
                maxLength={150}
              />
            </label>
          </section>

          <section className="public-intake-section">
            <h2>What brings you here?</h2>

            <label>
              Presenting concern *
              <textarea
                name="presentingConcern"
                value={form.presentingConcern}
                onChange={handleChange}
                placeholder="Share what you would like support with..."
                rows={5}
                maxLength={5000}
                required
              />
            </label>
          </section>

          <section className="public-intake-section">
            <h2>Your history</h2>

            <label>
              Personal history
              <textarea
                name="personalHistory"
                value={form.personalHistory}
                onChange={handleChange}
                placeholder="Share any relevant personal or family background..."
                rows={4}
                maxLength={5000}
              />
            </label>

            <label>
              Medical history
              <textarea
                name="medicalHistory"
                value={form.medicalHistory}
                onChange={handleChange}
                placeholder="Share any relevant medical history, if applicable..."
                rows={4}
                maxLength={5000}
              />
            </label>

            <label>
              Anything else you would like your therapist to know?
              <textarea
                name="additionalInformation"
                value={form.additionalInformation}
                onChange={handleChange}
                placeholder="Additional information (optional)"
                rows={4}
                maxLength={5000}
              />
            </label>
          </section>

          <section className="public-intake-consent">
            <h2>Digital consent</h2>

            <p>
              I confirm that the information I have provided is
              accurate to the best of my knowledge. I understand
              that this information will be shared with my
              therapist for the purpose of providing and
              managing my therapy services. I consent to its
              collection and use for these purposes.
            </p>

            <label className="public-intake-checkbox">
              <input
                type="checkbox"
                name="consentAccepted"
                checked={form.consentAccepted}
                onChange={handleChange}
                required
              />

              <span>
                I have read and agree to the digital consent above.
              </span>
            </label>
          </section>

          {error && (
            <p className="public-intake-error">{error}</p>
          )}

          <button
            type="submit"
            className="public-intake-submit"
            disabled={submitting}
          >
            {submitting ? 'Submitting...' : 'Submit intake form'}
          </button>

          <p className="public-intake-footer">
            Your responses will be shared with your therapist.
          </p>
        </form>
      </div>
    </main>
  );
}
