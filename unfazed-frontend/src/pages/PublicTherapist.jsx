
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../api/axiosInstance';
import { Navbar, Footer } from '../components/common';
import PublicBooking from '../components/PublicBooking';

export default function PublicTherapist() {
  const { slug } = useParams();

  const [t, setT] = useState(null);
  const [form, setForm] = useState({});
  const [msg, setMsg] = useState('');

  useEffect(() => {
    api.get(`/therapists/public/${slug}`)
      .then((res) => setT(res.data.therapist))
      .catch(() => setT(false));
  }, [slug]);

  const submit = async (e) => {
    e.preventDefault();

    try {
      await api.post(`/leads/${t._id}`, form);
      setMsg('Thank you. Your request has been received.');
      setForm({});
    } catch {
      setMsg('Unable to submit right now. Please try again.');
    }
  };

  const services = t?.services?.length
    ? t.services
    : [
        {
          name: 'Individual Therapy Session',
          description: 'One-to-one counselling and support.',
          duration: 60,
          price: t?.sessionFee || 1500,
        },
      ];

  if (t === false) {
    return (
      <>
        <Navbar />
        <div className="empty">Therapist profile not found.</div>
        <Footer />
      </>
    );
  }

  if (!t) {
    return <div className="empty">Loading profile…</div>;
  }

  return (
    <>
      <Navbar />

      <main className="public-profile">

        {/* Therapist introduction */}
        <section className="profile-hero">
          <span className="profile-eyebrow">
            UNFAZED / THERAPIST PROFILE
          </span>

          <div className="profile-avatar">
  {t.avatar ? (
    <img
      src={t.avatar}
      alt={`${t.name} profile`}
      onError={(e) => {
        e.currentTarget.style.display = 'none';
        e.currentTarget.nextElementSibling.style.display = 'flex';
      }}
    />
  ) : null}

  <span
    style={{
      display: t.avatar ? 'none' : 'flex',
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    {t.name?.split(' ').map((x) => x[0]).join('')}
  </span>
</div>
          <h1>{t.name}</h1>

          <h3>
            {t.headline || 'Therapist & Counsellor'}
          </h3>

          {t.location && <p>{t.location}</p>}

          <a href="#request" className="btn dark">
            Request a session ↗
          </a>
        </section>

        {/* Main profile content */}
        <div className="public-profile-layout">

          <div className="public-profile-main">

            <section className="section profile-about">
              <h2>About</h2>
              <p>
                {t.bio ||
                  'A supportive, confidential space to explore your needs and goals.'}
              </p>
            </section>

            {t.specializations?.length > 0 && (
              <section className="section">
                <h2>Specializations</h2>

                <div className="tag-row">
                  {t.specializations.map((item) => (
                    <span key={item}>{item}</span>
                  ))}
                </div>
              </section>
            )}

            {t.qualifications?.length > 0 && (
              <section className="section">
                <h2>Qualifications</h2>

                <ul className="qualification-list">
                  {t.qualifications.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              </section>
            )}

            <section className="section">
              <h2>Languages</h2>

              <p>
                {t.languages?.join(' · ') ||
                  'Contact therapist for details'}
              </p>
            </section>

            {t.experience > 0 && (
              <section className="section">
                <h2>Experience</h2>
                <p>{t.experience} years of experience</p>
              </section>
            )}

            {/* Services table */}
            <section className="section">
              <h2>Services & Fees</h2>

              <p className="services-intro">
                Explore the available sessions and their pricing.
              </p>

              <div className="services-table-wrapper">
                <table className="services-table">
                  <thead>
                    <tr>
                      <th>Service</th>
                      <th>Duration</th>
                      <th>Price</th>
                    </tr>
                  </thead>

                  <tbody>
                    {services.map((service, index) => (
                      <tr key={index}>
                        <td>
                          <strong>{service.name}</strong>
                          {service.description && (
                            <span className="service-description">
                              {service.description}
                            </span>
                          )}
                        </td>

                        <td>
                          {service.duration} minutes
                        </td>

                        <td className="service-price">
                          ₹{Number(service.price || 0).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <PublicBooking slug={slug} />

          </div>

          {/* Session request form */}
          <aside className="public-profile-sidebar">
            <section className="section request" id="request">
              <span className="profile-eyebrow">
                TAKE THE FIRST STEP
              </span>

              <h2>Request a Session</h2>

              <p>
                Share your details and the therapist can get in touch with you.
              </p>

              <form onSubmit={submit}>
                <label>
                  Your name
                  <input
                    required
                    value={form.name || ''}
                    onChange={(e) =>
                      setForm({ ...form, name: e.target.value })
                    }
                  />
                </label>

                <label>
                  Email
                  <input
                    type="email"
                    required
                    value={form.email || ''}
                    onChange={(e) =>
                      setForm({ ...form, email: e.target.value })
                    }
                  />
                </label>

                <label>
                  Phone
                  <input
                    type="tel"
                    value={form.phone || ''}
                    onChange={(e) =>
                      setForm({ ...form, phone: e.target.value })
                    }
                  />
                </label>

                <label>
                  What would you like support with?
                  <textarea
                    value={form.concern || ''}
                    onChange={(e) =>
                      setForm({ ...form, concern: e.target.value })
                    }
                  />
                </label>

                <label className="consent">
                  <input type="checkbox" required />
                  I agree to be contacted about this request.
                </label>

                <button className="btn dark" type="submit">
                  Send request ↗
                </button>

                {msg && <p className="form-message">{msg}</p>}
              </form>
            </section>
          </aside>

        </div>
      </main>

      <Footer />
    </>
  );
}
