import { useEffect, useState } from 'react';
import api from '../api/axiosInstance';

export default function useEntitlement() {
  const [features, setFeatures] = useState({});
  const [loading, setLoading] = useState(true);
  const [upgradeRequired, setUpgradeRequired] = useState(false);

  useEffect(() => {
    let active = true;

    const loadEntitlements = async () => {
      try {
        const response = await api.get('/subscription/current');

        if (active) {
          setFeatures(response.data?.plan?.features || {});
        }
      } catch (error) {
        if (active) {
          setFeatures({});
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadEntitlements();

    return () => {
      active = false;
    };
  }, []);

  const canAccess = featureKey => features[featureKey] === true;

  return {
    features,
    loading,
    upgradeRequired,
    setUpgradeRequired,
    canAccess
  };
}
