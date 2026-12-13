
import { useEffect, useState } from 'react';
import api from '../api/axiosInstance';
import { Shell } from './Dashboard';
import './Subscription.css';

const formatPrice = price =>
  Number(price || 0) === 0
    ? 'Free'
    : `₹${Number(price).toLocaleString('en-IN')}`;

const plansFallback = [
  {
    name: 'free',
    displayName: 'Free',
    description: 'A simple start for your therapy practice.',
    monthlyPrice: 0,
    caps: { activeClients: 5 },
    features: {
      analytics: false,
      templates: false,
      chat: false,
      packages: true
    }
  },
  {
    name: 'basic',
    displayName: 'Basic',
    description: 'More room to grow and manage your practice.',
    monthlyPrice: 499,
    caps: { activeClients: 25 },
    features: {
      analytics: true,
      templates: true,
      chat: false,
      packages: true
    }
  },
  {
    name: 'premium',
    displayName: 'Premium',
    description: 'Everything you need for a growing practice.',
    monthlyPrice: 999,
    caps: { activeClients: -1 },
    features: {
      analytics: true,
      templates: true,
      chat: true,
      packages: true
    }
  }
];

const featureLabels = [
  ['activeClients', 'Active clients'],
  ['analytics', 'Practice analytics'],
  ['templates', 'Documentation templates'],
  ['chat', 'Client chat'],
  ['packages', 'Client packages']
];

export default function Subscription() {
  const [plans, setPlans] = useState([]);
  const [subscription, setSubscription] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadSubscription = async () => {
      try {
        setLoading(true);
        setError('');

        const [plansResponse, currentResponse] = await Promise.all([
          api.get('/subscription/plans'),
          api.get('/subscription/current')
        ]);

        setPlans(
          Array.isArray(plansResponse.data) && plansResponse.data.length
            ? plansResponse.data
            : plansFallback
        );

        setSubscription(currentResponse.data);
      } catch (err) {
        setPlans(plansFallback);
        setError(
          err.response?.data?.message ||
          'Unable to load subscription information.'
        );
      } finally {
        setLoading(false);
      }
    };

    loadSubscription();
  }, []);

  const currentPlan = subscription?.plan;

  const currentTier = (
    subscription?.currentTier ||
    currentPlan?.name ||
    'free'
  ).toLowerCase();

  const usage = subscription?.usage || {};

  const clientLimit = Number(usage.clientLimit ?? 5);
  const activeClients = Number(usage.activeClients || 0);

  const unlimited =
    usage.unlimitedClients || clientLimit === -1;

  const usagePercentage = unlimited
    ? 0
    : Math.min(
        (activeClients / Math.max(clientLimit, 1)) * 100,
        100
      );

  const featureValue = (plan, key) => {
    if (key === 'activeClients') {
      const limit = plan.caps?.activeClients ?? 5;
      return limit === -1 ? 'Unlimited' : limit;
    }

    return plan.features?.[key] === true;
  };

  return (
    <Shell title="Subscription">
      <div className="subscription-page">

        <div className="subscription-header">
          <div>
            <p>
              Choose a plan that supports the way you work.
            </p>
          </div>
        </div>

        {error && (
          <div className="subscription-alert">
            {error}
          </div>
        )}

        {loading ? (
          <div className="subscription-loading">
            Loading your subscription...
          </div>
        ) : (
          <>
            <section className="subscription-current-card">
              <div className="subscription-current-top">
                <div>
                  <span className="subscription-label">
                    CURRENT PLAN
                  </span>

                  <h2>
                    {currentPlan?.displayName ||
                      currentTier.charAt(0).toUpperCase() +
                      currentTier.slice(1)}
                  </h2>

                  <p>
                    {currentPlan?.description ||
                      'Your current Unfazed subscription.'}
                  </p>
                </div>

                <span className="subscription-current-badge">
                  Active
                </span>
              </div>

              <div className="subscription-usage">
                <div className="subscription-usage-heading">
                  <span>Active clients</span>

                  <strong>
                    {activeClients} / {
                      unlimited ? 'Unlimited' : clientLimit
                    }
                  </strong>
                </div>

                {!unlimited && (
                  <div className="subscription-progress">
                    <div
                      style={{ width: `${usagePercentage}%` }}
                    />
                  </div>
                )}

                <small>
                  {unlimited
                    ? 'Your plan has no active client limit.'
                    : `${Math.max(
                        clientLimit - activeClients,
                        0
                      )} active client slots remaining.`}
                </small>
              </div>
            </section>

            <div className="subscription-plans-heading">
              <div>
                <h2>Choose your plan</h2>

                <p>
                  Simple plans designed for every stage of your practice.
                </p>
              </div>
            </div>

            <div className="subscription-plan-grid">
              {plans.map(plan => {
                const isCurrent =
                  plan.name?.toLowerCase() === currentTier;

                return (
                  <article
                    className={`subscription-plan-card ${
                      plan.name === 'premium' ? 'featured' : ''
                    }`}
                    key={plan._id || plan.name}
                  >
                    {plan.name === 'premium' && (
                      <span className="subscription-popular">
                        MOST FEATURES
                      </span>
                    )}

                    <div className="subscription-plan-top">
                      <h3>{plan.displayName}</h3>
                      <p>{plan.description}</p>
                    </div>

                    <div className="subscription-price">
                      <strong>
                        {formatPrice(plan.monthlyPrice)}
                      </strong>

                      {Number(plan.monthlyPrice) > 0 && (
                        <span>/ month</span>
                      )}
                    </div>

                    <div className="subscription-plan-features">
                      {featureLabels.map(([key, label]) => {
                        const value = featureValue(plan, key);
                        const available = value === true;

                        return (
                          <div key={key}>
                            <span
                              className={
                                key === 'activeClients' || available
                                  ? 'feature-check'
                                  : 'feature-unavailable'
                              }
                            >
                              {key === 'activeClients'
                                ? '✓'
                                : available
                                  ? '✓'
                                  : '—'}
                            </span>

                            <span>{label}</span>

                            {key === 'activeClients' && (
                              <strong>{value}</strong>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <button
                      className={
                        isCurrent
                          ? 'subscription-current-button'
                          : 'subscription-upgrade-button'
                      }
                      disabled
                      title={
                        isCurrent
                          ? 'This is your current plan.'
                          : 'Paid subscription upgrades will be available in a future update.'
                      }
                    >
                      {isCurrent
                        ? 'Current Plan'
                        : 'Upgrade — Coming Soon'}
                    </button>
                  </article>
                );
              })}
            </div>

            <p className="subscription-note">
              Paid subscription upgrades are not available yet.
              No payment will be collected through these buttons.
              Payment integration will be introduced in a future update.
            </p>
          </>
        )}
      </div>
    </Shell>
  );
}
