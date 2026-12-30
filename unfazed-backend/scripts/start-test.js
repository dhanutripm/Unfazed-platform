import dotenv from 'dotenv';

dotenv.config();

if (process.env.NODE_ENV === 'production') {
  throw new Error('Test mode cannot run in production.');
}

const originalUri = process.env.MONGO_URI;

if (!originalUri) {
  throw new Error('MONGO_URI is missing.');
}

let testUri;

try {
  const parsed = new URL(originalUri);
  const database = decodeURIComponent(parsed.pathname.slice(1));

  if (database !== 'unfazed_dev') {
    throw new Error('Expected the normal development database to be unfazed_dev.');
  }

  parsed.pathname = '/unfazed_test';
  testUri = parsed.toString();
} catch (error) {
  throw new Error(`Cannot safely configure test database: ${error.message}`);
}

process.env.MONGO_URI = testUri;
process.env.NODE_ENV = 'development';
process.env.ENABLE_DEMO_PAYMENTS = 'true';

console.log('Starting Unfazed isolated test environment.');
console.log('Database: unfazed_test');
console.log('Demo payments: enabled for this local process only.');

await import('../server.js');
