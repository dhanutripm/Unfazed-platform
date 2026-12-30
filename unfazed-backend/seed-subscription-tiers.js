import dotenv from 'dotenv';
import mongoose from 'mongoose';
import SubscriptionTierConfig from './src/models/SubscriptionTierConfig.js';

dotenv.config();

const tiers = [
  {
    name: 'free',
    displayName: 'Free',
    description: 'Essential tools to start your therapy practice.',
    monthlyPrice: 0,
    caps: {
      activeClients: 5
    },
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
    description: 'More room to grow your independent practice.',
    monthlyPrice: 499,
    caps: {
      activeClients: 25
    },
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
    description: 'Advanced tools for a growing therapy practice.',
    monthlyPrice: 999,
    caps: {
      activeClients: -1
    },
    features: {
      analytics: true,
      templates: true,
      chat: true,
      packages: true
    }
  }
];

async function seedTiers() {
  try {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Refusing to seed subscription plans in production.');
    }

    const originalUri = process.env.MONGO_URI;
    if (!originalUri) {
      throw new Error('MONGO_URI is missing.');
    }

    const testUri = new URL(originalUri);
    const sourceDatabase = decodeURIComponent(testUri.pathname.slice(1));

    if (sourceDatabase !== 'unfazed_dev') {
      throw new Error(
        'Safety check failed: expected source database unfazed_dev.'
      );
    }

    testUri.pathname = '/unfazed_test';

    await mongoose.connect(testUri.toString());
    console.log('Connected to isolated database:', mongoose.connection.name);

    for (const tier of tiers) {
      await SubscriptionTierConfig.findOneAndUpdate(
        { name: tier.name },
        { $set: tier },
        { upsert: true, new: true, runValidators: true }
      );

      console.log(`Saved subscription plan: ${tier.displayName}`);
    }

    console.log('All subscription plans saved successfully.');
  } catch (error) {
    console.error('Subscription plan seeding failed:', error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedTiers();
