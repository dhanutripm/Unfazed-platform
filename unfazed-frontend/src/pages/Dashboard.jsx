
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axiosInstance';
import { useAuth } from '../context/AuthContext';

const nav = [
  ['Overview', '/dashboard'],
  ['Clients', '/dashboard/clients'],
  ['Schedule', '/dashboard/schedule'],
  ['Notes', '/dashboard/notes'],
  ['Chat', '/dashboard/chat'],
  ['Payments', '/dashboard/payments'],
  ['Packages', '/dashboard/packages'],
  ['Analytics', '/dashboard/analytics'],
  ['Subscription', '/dashboard/subscription'],
  ['Profile', '/dashboard/profile']
];

export function Shell({ children, title = 'Overview' }) {
  const { therapist, logout } = useAuth();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" to="/">
          unfazed<span>.</span>
        </Link>

        <small>YOUR PRACTICE</small>

        {nav.map(n => (
          <Link
            className={title === n[0] ? 'active' : ''}
            to={n[1]}
            key={n[0]}
          >
            {n[0]}
          </Link>
        ))}

        <div className="side-bottom">
          <b>{therapist?.name}</b>
          <span>{therapist?.email}</span>
          <button onClick={logout}>Sign out</button>
        </div>
      </aside>

      <main className="workspace">
        <header className="work-top">
          <div>
            <small>
              THERAPIST WORKSPACE / {title.toUpperCase()}
            </small>
            <h1>{title}</h1>
          </div>

          <Link
            className="btn dark small"
            to={`/t/${therapist?.slug || ''}`}
          >
            View public page ↗
          </Link>
        </header>

        {children}
      </main>
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get('/dashboard')
      .then(r => setData(r.data))
      .catch(() =>
        setData({
          activeClients: 0,
          totalSessions: 0,
          revenue: 0,
          upcoming: []
        })
      );
  }, []);

  return (
    <Shell>
      <div className="metric-grid">
        <div>
          <span>ACTIVE CLIENTS</span>
          <b>{data?.activeClients ?? '—'}</b>
          <small>Clients in your practice</small>
        </div>

        <div>
          <span>TOTAL SESSIONS</span>
          <b>{data?.totalSessions ?? '—'}</b>
          <small>All recorded sessions</small>
        </div>

        <div>
          <span>REVENUE</span>
          <b>₹{(data?.revenue || 0).toLocaleString('en-IN')}</b>
          <small>Confirmed payments</small>
        </div>

        <div>
          <span>UPCOMING</span>
          <b>{data?.upcoming?.length ?? '—'}</b>
          <small>Next scheduled sessions</small>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <span className="eyebrow">YOUR DAY, AT A GLANCE</span>
            <h2>Upcoming sessions</h2>
          </div>

          <Link to="/dashboard/schedule">
            Open calendar ↗
          </Link>
        </div>

        {data?.upcoming?.length ? (
          data.upcoming.map(s => (
            <div className="list-row" key={s._id}>
              <b>{s.client_id?.name || 'Client session'}</b>
              <span>{new Date(s.startsAt).toLocaleString()}</span>
              <span>{s.duration} min</span>
            </div>
          ))
        ) : (
          <div className="empty">
            <span>✳</span>
            <h3>Your calendar starts here.</h3>
            <p>Add availability and create your first appointment.</p>
            <Link
              className="btn outline"
              to="/dashboard/schedule"
            >
              Set availability ↗
            </Link>
          </div>
        )}
      </div>

      <div className="quick-grid">
        {nav.slice(1).map(n => (
          <Link className="quick-card" to={n[1]} key={n[0]}>
            <span>↗</span>
            <b>{n[0]}</b>
            <small>Manage your {n[0].toLowerCase()}</small>
          </Link>
        ))}
      </div>
    </Shell>
  );
}

export function DataPage({
  title,
  endpoint,
  fields,
  createLabel
}) {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({});
  const [error, setError] = useState('');

  const load = () =>
    api.get(endpoint)
      .then(r => setItems(Array.isArray(r.data) ? r.data : []))
      .catch(() => {});

  useEffect(() => {
    load();
  }, [endpoint]);

  const submit = async e => {
    e.preventDefault();

    try {
      await api.post(endpoint, form);
      setForm({});
      setError('');
      load();
    } catch (err) {
      setError(
        err.response?.data?.message || 'Could not save.'
      );
    }
  };

  return (
    <Shell title={title}>
      <div className="panel">
        <h2>{createLabel || `Add ${title.slice(0, -1)}`}</h2>

        <form className="inline-form" onSubmit={submit}>
          {fields.map(f => (
            <label key={f.key}>
              {f.label}

              <input
                required={f.required !== false}
                type={f.type || 'text'}
                value={form[f.key] ?? ''}
                onChange={e =>
                  setForm({
                    ...form,
                    [f.key]: f.type === 'number'
                      ? Number(e.target.value)
                      : e.target.value
                  })
                }
                placeholder={f.placeholder || f.label}
              />
            </label>
          ))}

          <button className="btn dark">Save ↗</button>
        </form>

        {error && <p className="error">{error}</p>}
      </div>

      <div className="panel">
        <h2>{title} directory</h2>

        {items.length ? (
          items.map(i => (
            <div className="list-row" key={i._id}>
              <b>
                {i.name || i.title || i.content || i.type || 'Record'}
              </b>

              <span>
                {i.email ||
                  i.status ||
                  (i.startsAt && new Date(i.startsAt).toLocaleString()) ||
                  (i.amount && `₹${i.amount}`) ||
                  ''}
              </span>
            </div>
          ))
        ) : (
          <div className="empty">
            No records yet. Add your first entry above.
          </div>
        )}
      </div>
    </Shell>
  );
}

export function Profile() {
  const { therapist, updateTherapist } = useAuth();

  const [form, setForm] = useState({
    name: '',
    headline: '',
    bio: '',
    avatar: '',
    location: '',
    specializations: '',
    languages: '',
    qualifications: '',
    sessionFee: 1500,
    experience: 0,
    services: [],
    isPublished: true
  });

  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (therapist) {
      setForm({
        name: therapist.name || '',
        headline: therapist.headline || '',
        bio: therapist.bio || '',
        avatar: therapist.avatar || '',
        location: therapist.location || '',
        specializations: (therapist.specializations || []).join(', '),
        languages: (therapist.languages || []).join(', '),
        qualifications: (therapist.qualifications || []).join(', '),
        sessionFee: therapist.sessionFee ?? 1500,
        experience: therapist.experience ?? 0,
        services: therapist.services?.length
          ? therapist.services.map(s => ({ ...s }))
          : [],
        isPublished: therapist.isPublished !== false
      });
    }
  }, [therapist]);

  const handleChange = e => {
    const { name, value, type, checked } = e.target;

    setForm(prev => ({
      ...prev,
      [name]: type === 'checkbox'
        ? checked
        : type === 'number'
          ? Number(value)
          : value
    }));
  };

  const addService = () => {
    setForm(prev => ({
      ...prev,
      services: [
        ...prev.services,
        {
          name: '',
          description: '',
          duration: 60,
          price: Number(prev.sessionFee) || 1500
        }
      ]
    }));
  };

  const updateService = (index, field, value) => {
    setForm(prev => ({
      ...prev,
      services: prev.services.map((s, i) =>
        i === index
          ? {
              ...s,
              [field]: field === 'duration' || field === 'price'
                ? Number(value)
                : value
            }
          : s
      )
    }));
  };

  const removeService = index => {
    setForm(prev => ({
      ...prev,
      services: prev.services.filter((_, i) => i !== index)
    }));
  };

  const save = async e => {
    e.preventDefault();

    setBusy(true);
    setMsg('');
    setError('');

    try {
      const payload = {
        ...form,

        specializations: form.specializations
          .split(',')
          .map(x => x.trim())
          .filter(Boolean),

        languages: form.languages
          .split(',')
          .map(x => x.trim())
          .filter(Boolean),

        qualifications: form.qualifications
          .split(',')
          .map(x => x.trim())
          .filter(Boolean),

        sessionFee: Number(form.sessionFee),
        experience: Number(form.experience),

        services: form.services
          .filter(s => s.name.trim())
      };

      const response = await api.put(
        '/therapists/profile',
        payload
      );

      updateTherapist(response.data.therapist);

      setMsg('Profile saved successfully.');
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not save profile. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title="Profile">
      <form className="panel profile-form" onSubmit={save}>
        <span className="eyebrow">YOUR PROFESSIONAL IDENTITY</span>

        <h2>Public therapist profile</h2>

        <p>
          Share your professional information with people
          looking for support.
        </p>

        <label>
          Full name
          <input
            name="name"
            required
            value={form.name}
            onChange={handleChange}
          />
        </label>

        <label>
          Professional headline
          <input
            name="headline"
            value={form.headline}
            onChange={handleChange}
            placeholder="Therapist & Counsellor"
          />
        </label>

        <label>
          Profile photo URL
          <input
            name="avatar"
            type="url"
            value={form.avatar}
            onChange={handleChange}
            placeholder="https://example.com/photo.jpg"
          />
        </label>

        {form.avatar && (
          <div style={{ margin: '12px 0' }}>
            <p>Profile photo preview</p>

            <img
              src={form.avatar}
              alt="Profile preview"
              onError={e => {
                e.currentTarget.style.display = 'none';
              }}
              style={{
                width: '110px',
                height: '110px',
                objectFit: 'cover',
                borderRadius: '50%'
              }}
            />
          </div>
        )}

        <label>
          About you
          <textarea
            name="bio"
            rows="5"
            value={form.bio}
            onChange={handleChange}
            placeholder="Tell clients about your approach and experience..."
          />
        </label>

        <label>
          Location
          <input
            name="location"
            value={form.location}
            onChange={handleChange}
            placeholder="Bangalore, India"
          />
        </label>

        <label>
          Specializations (comma separated)
          <input
            name="specializations"
            value={form.specializations}
            onChange={handleChange}
            placeholder="Anxiety, Depression, Relationships"
          />
        </label>

        <label>
          Languages (comma separated)
          <input
            name="languages"
            value={form.languages}
            onChange={handleChange}
            placeholder="English, Hindi, Kannada"
          />
        </label>

        <label>
          Professional qualifications (comma separated)
          <input
            name="qualifications"
            value={form.qualifications}
            onChange={handleChange}
            placeholder="M.Sc Psychology, Certified Counsellor"
          />
        </label>

        <div className="form-grid">
          <label>
            Session fee (INR)
            <input
              name="sessionFee"
              type="number"
              min="0"
              value={form.sessionFee}
              onChange={handleChange}
            />
          </label>

          <label>
            Years of experience
            <input
              name="experience"
              type="number"
              min="0"
              value={form.experience}
              onChange={handleChange}
            />
          </label>
        </div>

        <hr />

        <div className="panel-head">
          <div>
            <span className="eyebrow">YOUR OFFERINGS</span>
            <h2>Services</h2>
          </div>

          <button
            type="button"
            className="btn outline"
            onClick={addService}
          >
            + Add service
          </button>
        </div>

        {form.services.length === 0 && (
          <div className="empty">
            No services added yet. Add the services you offer.
          </div>
        )}

        {form.services.map((service, index) => (
          <div
            className="panel"
            key={index}
            style={{ marginTop: '16px' }}
          >
            <div className="panel-head">
              <h3>Service {index + 1}</h3>

              <button
                type="button"
                className="btn outline"
                onClick={() => removeService(index)}
              >
                Remove
              </button>
            </div>

            <label>
              Service name
              <input
                required
                value={service.name}
                onChange={e =>
                  updateService(index, 'name', e.target.value)
                }
                placeholder="Individual therapy"
              />
            </label>

            <label>
              Description
              <textarea
                value={service.description || ''}
                onChange={e =>
                  updateService(index, 'description', e.target.value)
                }
                placeholder="Describe this service..."
              />
            </label>

            <div className="form-grid">
              <label>
                Duration
                <select
                  value={service.duration || 60}
                  onChange={e =>
                    updateService(index, 'duration', e.target.value)
                  }
                >
                  <option value="30">30 minutes</option>
                  <option value="45">45 minutes</option>
                  <option value="60">60 minutes</option>
                  <option value="90">90 minutes</option>
                </select>
              </label>

              <label>
                Price (INR)
                <input
                  type="number"
                  min="0"
                  value={service.price ?? 0}
                  onChange={e =>
                    updateService(index, 'price', e.target.value)
                  }
                />
              </label>
            </div>
          </div>
        ))}

        <hr />

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px'
          }}
        >
          <input
            type="checkbox"
            name="isPublished"
            checked={form.isPublished}
            onChange={handleChange}
          />

          Publish my public therapist profile
        </label>

        <p>
          When unpublished, visitors will not be able to access
          your public profile.
        </p>

        <button
          className="btn dark"
          type="submit"
          disabled={busy}
        >
          {busy ? 'Saving...' : 'Save profile ↗'}
        </button>

        {msg && <p>{msg}</p>}
        {error && <p className="error">{error}</p>}

        <p>Your public URL: /t/{therapist?.slug}</p>
      </form>
    </Shell>
  );
}
