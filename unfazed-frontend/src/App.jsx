
import React from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate
} from 'react-router-dom';

import { AuthProvider } from './context/AuthContext';
import { Protected } from './components/common';

import Home from './pages/Home';
import Auth from './pages/Auth';
import Clients from './pages/Clients';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import PublicIntake from './pages/PublicIntake';
import Payments from './pages/Payments';
import Subscription from './pages/Subscription';
import Notes from './pages/Notes';
import Chat from './pages/Chat';
import PublicChat from './pages/PublicChat';

import Dashboard, {
  Shell,
  DataPage,
  Profile
} from './pages/Dashboard';

import PublicTherapist from './pages/PublicTherapist';
import Schedule from './pages/Schedule';

function Guard({ children }) {
  return <Protected>{children}</Protected>;
}

function Simple({ title, endpoint, fields }) {
  return (
    <Guard>
      <DataPage
        title={title}
        endpoint={endpoint}
        fields={fields}
      />
    </Guard>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>

          {/* Home */}
          <Route path="/" element={<Home />} />

          {/* Authentication */}
          <Route path="/login" element={<Auth />} />
          <Route
            path="/register"
            element={<Auth mode="register" />}
          />

          {/* Password recovery */}
          <Route
            path="/forgot-password"
            element={<ForgotPassword />}
          />
          <Route
            path="/reset-password/:token"
            element={<ResetPassword />}
          />

          {/* Public therapist profile */}
          <Route
            path="/t/:slug"
            element={<PublicTherapist />}
          />

          {/* Dashboard */}
          <Route
            path="/dashboard"
            element={
              <Guard>
                <Dashboard />
              </Guard>
            }
          />

          {/* Clients */}
          <Route
            path="/dashboard/clients"
            element={
              <Guard>
                <Clients />
              </Guard>
            }
          />

          {/* Scheduling */}
          <Route
            path="/dashboard/schedule"
            element={
              <Guard>
                <Schedule />
              </Guard>
            }
          />

          {/* Clinical Documentation */}
          <Route
            path="/dashboard/notes"
            element={
              <Guard>
                <Notes />
              </Guard>
            }
          />

          {/* Therapist Chat */}
          <Route
            path="/dashboard/chat"
            element={
              <Guard>
                <Chat />
              </Guard>
            }
          />

          {/* Payments */}
          <Route
            path="/dashboard/payments"
            element={<Payments />}
          />

          {/* Subscription */}
          <Route
            path="/dashboard/subscription"
            element={
              <Guard>
                <Subscription />
              </Guard>
            }
          />

          {/* Packages */}
          <Route
            path="/dashboard/packages"
            element={
              <Simple
                title="Packages"
                endpoint="/packages"
                fields={[
                  {
                    key: 'name',
                    label: 'Package name'
                  },
                  {
                    key: 'sessions',
                    label: 'Number of sessions',
                    type: 'number'
                  },
                  {
                    key: 'price',
                    label: 'Price',
                    type: 'number'
                  },
                  {
                    key: 'validityDays',
                    label: 'Validity days',
                    type: 'number'
                  }
                ]}
              />
            }
          />

          {/* Analytics */}
          <Route
            path="/dashboard/analytics"
            element={
              <Guard>
                <AnalyticsPage />
              </Guard>
            }
          />

          {/* Profile */}
          <Route
            path="/dashboard/profile"
            element={
              <Guard>
                <Profile />
              </Guard>
            }
          />

          {/* Public client chat invitation */}
          <Route
            path="/chat/invite/:token"
            element={<PublicChat />}
          />

          {/* Public intake form */}
          <Route
            path="/intake/:token"
            element={<PublicIntake />}
          />

          {/* Unknown routes */}
          <Route
            path="*"
            element={<Navigate to="/" replace />}
          />

        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

function AnalyticsPage() {
  return (
    <Shell title="Analytics">
      <AnalyticsContent />
    </Shell>
  );
}

function AnalyticsContent() {
  return <AnalyticsFetch />;
}

function AnalyticsFetch() {
  const [data, setData] = React.useState(null);
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    import('./api/axiosInstance')
      .then(({ default: api }) =>
        api.get('/analytics')
          .then(response => {
            setData(response.data);
          })
          .catch(err => {
            if (
              err.response?.status === 403 ||
              err.response?.data?.upgradeRequired
            ) {
              setError(
                'Practice analytics are available on the Basic and Premium plans. Upgrade your plan to access revenue trends and session insights.'
              );
            } else {
              setError(
                err.response?.data?.message ||
                'Unable to load analytics. Please try again later.'
              );
            }
          })
      )
      .catch(() => {
        setError('Unable to connect to the analytics service.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="panel">
        <p>Loading practice analytics...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel">
        <h2>Upgrade your plan</h2>
        <p>{error}</p>
        <a href="/dashboard/subscription">
          View subscription plans →
        </a>
      </div>
    );
  }

  return (
    <div className="panel">
      <h2>Practice insights</h2>

      <p>
        Revenue trend is calculated by MongoDB aggregation,
        based on payments marked paid.
      </p>

      {data?.revenueTrend?.length ? (
        data.revenueTrend.map(item => (
          <div className="list-row" key={item._id}>
            <b>{item._id}</b>
            <span>
              ₹{item.revenue.toLocaleString('en-IN')}
            </span>
          </div>
        ))
      ) : (
        <div className="empty">
          Analytics will appear when your practice has completed payment records.
        </div>
      )}

      <h3>Session status</h3>

      {data?.sessionStatus?.map(item => (
        <div className="list-row" key={item._id}>
          <b>{item._id}</b>
          <span>{item.count}</span>
        </div>
      ))}
    </div>
  );
}
