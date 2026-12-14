import Therapist from '../models/Therapist.js';
import Client from '../models/Client.js';
import SubscriptionTierConfig from '../models/SubscriptionTierConfig.js';

export async function getTherapistTier(therapistId) {
  const therapist = await Therapist.findById(therapistId);

  if (!therapist) {
    const error = new Error('Therapist account not found.');
    error.status = 404;
    throw error;
  }

  let tier = await SubscriptionTierConfig.findOne({
    name: therapist.subscriptionTier
  });

  // Fall back to Free if the assigned tier is missing.
  if (!tier) {
    tier = await SubscriptionTierConfig.findOne({ name: 'free' });
  }

  if (!tier) {
    const error = new Error('Subscription plans are not configured.');
    error.status = 500;
    throw error;
  }

  return { therapist, tier };
}

export async function canAccess(therapistId, featureKey) {
  const { tier } = await getTherapistTier(therapistId);

  return tier.features?.[featureKey] === true;
}

export async function assertFeature(therapistId, featureKey) {
  const allowed = await canAccess(therapistId, featureKey);

  if (!allowed) {
    const error = new Error(
      'This feature is not available on your current plan. Please upgrade.'
    );

    error.status = 403;
    error.upgradeRequired = true;
    throw error;
  }
}

export async function getClientLimit(therapistId) {
  const { tier } = await getTherapistTier(therapistId);
  const limit = tier.caps?.activeClients ?? 5;

  if (!Number.isInteger(limit) || limit < -1) {
    const error = new Error('The active-client limit is incorrectly configured.');
    error.status = 500;
    throw error;
  }

  return limit;
}

export async function assertCanAddClient(therapistId) {
  const limit = await getClientLimit(therapistId);

  // -1 means unlimited.
  if (limit === -1) {
    return;
  }

  const activeClientCount = await Client.countDocuments({
    therapist_id: therapistId,
    status: 'active'
  });

  if (activeClientCount >= limit) {
    const error = new Error(
      `Your ${limit}-active-client limit has been reached. Upgrade your plan to add more active clients.`
    );

    error.status = 403;
    error.upgradeRequired = true;
    error.clientLimitReached = true;
    throw error;
  }
}

export async function getSubscriptionDetails(therapistId) {
  const { therapist, tier } = await getTherapistTier(therapistId);

  const activeClientCount = await Client.countDocuments({
    therapist_id: therapistId,
    status: 'active'
  });

  const clientLimit = tier.caps?.activeClients ?? 5;

  return {
    currentTier: therapist.subscriptionTier,
    plan: {
      name: tier.name,
      displayName: tier.displayName,
      description: tier.description,
      monthlyPrice: tier.monthlyPrice,
      caps: tier.caps,
      features: tier.features
    },
    usage: {
      activeClients: activeClientCount,
      clientLimit,
      unlimitedClients: clientLimit === -1
    }
  };
}
