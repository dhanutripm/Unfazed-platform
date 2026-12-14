
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

import Therapist from './src/models/Therapist.js';
import Client from './src/models/Client.js';
import Session from './src/models/Session.js';
import Payment from './src/models/Payment.js';
import Availability from './src/models/Availability.js';
import ClientPackage from './src/models/ClientPackage.js';
import Conversation from './src/models/Conversation.js';
import Lead from './src/models/Lead.js';
import Message from './src/models/Message.js';
import Package from './src/models/Package.js';
import SessionNote from './src/models/SessionNote.js';

dotenv.config();

const DEMO_EMAIL = 'demo.therapist@unfazed.local';
const DEMO_SLUG = 'unfazed-demo-therapist';
const TIME_ZONE = 'Asia/Kolkata';

function assertSafeConfiguration() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Demo seeding is disabled in production.');
  }

  if (process.env.SEED_DEMO_DATA !== 'true') {
    throw new Error('Set SEED_DEMO_DATA=true to enable demo seeding.');
  }

  if (
    process.env.SEED_DEMO_DATA_CONFIRM !==
    'I_UNDERSTAND_THIS_IS_DEMO_DATA'
  ) {
    throw new Error('Demo seeding confirmation is missing.');
  }

  if (!process.env.MONGO_URI?.trim()) {
    throw new Error('MONGO_URI is missing.');
  }

  if (!process.env.DEMO_THERAPIST_PASSWORD ||
      process.env.DEMO_THERAPIST_PASSWORD.length < 8) {
    throw new Error('Set a demo therapist password of at least 8 characters.');
  }

  const uri = new URL(process.env.MONGO_URI.trim());

  const databaseName = decodeURIComponent(
    uri.pathname.slice(1).split('/')[0]
  );

  if (databaseName !== 'unfazed_dev') {
    throw new Error(
      `Unsafe database "${databaseName}". Only unfazed_dev is allowed.`
    );
  }
}

async function upsert(Model, filter, document) {
  return Model.findOneAndUpdate(
    filter,
    { $setOnInsert: document },
    {
      upsert: true,
      new: true,
      runValidators: true,
      setDefaultsOnInsert: true
    }
  );
}

function getIndiaDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);

  const result = {};

  for (const part of parts) {
    if (part.type !== 'literal') {
      result[part.type] = Number(part.value);
    }
  }

  return result;
}

function getNextWeekdayDate(index) {
  const today = getIndiaDateParts();

  let checkedDays = 0;
  let foundDays = 0;

  while (checkedDays < 30) {
    checkedDays++;

    const date = new Date(
      Date.UTC(today.year, today.month - 1, today.day + checkedDays)
    );

    const weekday = date.getUTCDay();

    if (weekday >= 1 && weekday <= 5) {
      if (foundDays === index) {
        return date.toISOString().slice(0, 10);
      }

      foundDays++;
    }
  }

  throw new Error('Could not generate future weekday dates.');
}

function createIndiaDate(date, time) {
  return new Date(`${date}T${time}:00+05:30`);
}

async function seedDemoData() {
  assertSafeConfiguration();

  await mongoose.connect(process.env.MONGO_URI.trim());

  if (mongoose.connection.name !== 'unfazed_dev') {
    throw new Error('Connected database is not unfazed_dev.');
  }

  console.log('Connected to development database:', mongoose.connection.name);

  // 1. DEMO THERAPIST

  const existingSlug = await Therapist.findOne({
    slug: DEMO_SLUG,
    email: { $ne: DEMO_EMAIL }
  });

  if (existingSlug) {
    throw new Error(
      'The demo profile slug is already used by another therapist.'
    );
  }

  const passwordHash = await bcrypt.hash(
    process.env.DEMO_THERAPIST_PASSWORD,
    12
  );

  const therapist = await upsert(
    Therapist,
    { email: DEMO_EMAIL },
    {
      name: 'Alex Morgan (Demo Therapist)',
      email: DEMO_EMAIL,
      password_hash: passwordHash,
      slug: DEMO_SLUG,
      headline: 'Counsellor | Demo Profile',
      bio: 'This is a fictional demonstration profile for testing the Unfazed platform.',
      specializations: [
        'Stress Management',
        'Relationship Counselling',
        'Personal Growth'
      ],
      languages: ['English', 'Hindi'],
      sessionFee: 1500,
      currency: 'INR',
      experience: 5,
      qualifications: ['MA Psychology (Demo)'],
      location: 'Bengaluru',
      subscriptionTier: 'premium',
      isPublished: true,
      services: [
        {
          name: 'Individual Therapy',
          description: 'One-to-one counselling session.',
          duration: 60,
          price: 1500
        },
        {
          name: 'Follow-up Session',
          description: 'Follow-up counselling session.',
          duration: 45,
          price: 1200
        }
      ]
    }
  );

  console.log('Demo therapist ready:', therapist.email);

  // 2. DEMO CLIENTS

  const clientData = [
    {
      name: 'Jordan Lee (Demo Client)',
      email: 'jordan.demo@unfazed.invalid'
    },
    {
      name: 'Taylor Smith (Demo Client)',
      email: 'taylor.demo@unfazed.invalid'
    },
    {
      name: 'Casey Brown (Demo Client)',
      email: 'casey.demo@unfazed.invalid'
    }
  ];

  const clients = [];

  for (const item of clientData) {
    const client = await upsert(
      Client,
      {
        therapist_id: therapist._id,
        email: item.email
      },
      {
        therapist_id: therapist._id,
        name: item.name,
        email: item.email,
        status: 'active',
        tags: ['demo', 'seed:demo'],
        intake: {},
        consent: {
          accepted: false
        }
      }
    );

    clients.push(client);
  }

  console.log('Demo clients ready:', clients.length);

  // 3. AVAILABILITY

  const weekly = [1, 2, 3, 4, 5].map(day => ({
    day,
    start: '09:00',
    end: '17:00'
  }));

  await upsert(
    Availability,
    { therapist_id: therapist._id },
    {
      therapist_id: therapist._id,
      weekly,
      overrides: [],
      bufferMinutes: 15,
      durations: [30, 45, 60]
    }
  );

  console.log('Demo availability ready.');

  // 4. FUTURE DEMO SESSIONS

  const sessionData = [
    {
      date: getNextWeekdayDate(0),
      time: '10:00',
      duration: 60
    },
    {
      date: getNextWeekdayDate(1),
      time: '13:00',
      duration: 45
    },
    {
      date: getNextWeekdayDate(2),
      time: '15:00',
      duration: 60
    }
  ];

  const sessions = [];

  for (let i = 0; i < clients.length; i++) {
    const item = sessionData[i];

    const session = await upsert(
      Session,
      {
        therapist_id: therapist._id,
        client_id: clients[i]._id,
        type: 'Individual therapy'
      },
      {
        therapist_id: therapist._id,
        client_id: clients[i]._id,
        startsAt: createIndiaDate(item.date, item.time),
        duration: item.duration,
        status: 'booked',
        type: 'Individual therapy',
        timezone: TIME_ZONE,
        reminderSent: false
      }
    );

    sessions.push(session);
  }

  console.log('Future demo sessions ready:', sessions.length);

  // 5. DEMO PAYMENTS

  const paymentAmounts = [1500, 1200, 1500];

  for (let i = 0; i < sessions.length; i++) {
    const netAmount = paymentAmounts[i];
    const platformFee = Number((netAmount * 0.05).toFixed(2));
    const totalAmount = Number((netAmount + platformFee).toFixed(2));

    await upsert(
      Payment,
      {
        therapist_id: therapist._id,
        session_id: sessions[i]._id
      },
      {
        therapist_id: therapist._id,
        client_id: clients[i]._id,
        session_id: sessions[i]._id,
        amount: totalAmount,
        platform_fee: platformFee,
        net_amount: netAmount,
        currency: 'INR',
        status: 'pending'
      }
    );
  }

  console.log('Pending demo payments ready.');

  // 6. DEMO PACKAGE

  const demoPackage = await upsert(
    Package,
    {
      therapist_id: therapist._id,
      name: 'Demo Wellness Package'
    },
    {
      therapist_id: therapist._id,
      name: 'Demo Wellness Package',
      sessions: 4,
      price: 5000,
      validityDays: 60,
      description: 'Fictional four-session demonstration package.',
      active: true
    }
  );

  for (const client of clients) {
    await upsert(
      ClientPackage,
      {
        therapist_id: therapist._id,
        client_id: client._id,
        package_id: demoPackage._id
      },
      {
        therapist_id: therapist._id,
        client_id: client._id,
        package_id: demoPackage._id,
        remainingSessions: 4,
        expiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000)
      }
    );
  }

  console.log('Demo client packages ready.');

  // 7. DEMO SESSION NOTES

  for (let i = 0; i < sessions.length; i++) {
    await upsert(
      SessionNote,
      {
        therapist_id: therapist._id,
        client_id: clients[i]._id,
        session_id: sessions[i]._id,
        type: 'private'
      },
      {
        therapist_id: therapist._id,
        client_id: clients[i]._id,
        session_id: sessions[i]._id,
        type: 'private',
        format: 'freeform',
        content: 'DEMO NOTE: Initial session preparation. This fictional note is for testing only.'
      }
    );
  }

  console.log('Demo session notes ready.');

  // 8. DEMO CONVERSATION

  const conversation = await upsert(
    Conversation,
    {
      therapist_id: therapist._id,
      client_id: clients[0]._id
    },
    {
      therapist_id: therapist._id,
      client_id: clients[0]._id,
      isActive: true
    }
  );

  // 9. DEMO MESSAGES

  const messages = [
    {
      senderRole: 'client',
      sender_id: clients[0]._id,
      text: 'DEMO: Hello, I would like to discuss my upcoming session.'
    },
    {
      senderRole: 'therapist',
      sender_id: therapist._id,
      text: 'DEMO: Hello! Your session details are available in your dashboard.'
    }
  ];

  for (const item of messages) {
    await upsert(
      Message,
      {
        conversation_id: conversation._id,
        senderRole: item.senderRole,
        text: item.text
      },
      {
        conversation_id: conversation._id,
        senderRole: item.senderRole,
        sender_id: item.sender_id,
        text: item.text,
        readAt: null
      }
    );
  }

  await Conversation.updateOne(
    { _id: conversation._id },
    { $set: { lastMessageAt: new Date() } }
  );

  console.log('Demo conversation and messages ready.');

  // 10. DEMO LEAD

  await upsert(
    Lead,
    {
      therapist_id: therapist._id,
      email: 'prospect.demo@unfazed.invalid'
    },
    {
      therapist_id: therapist._id,
      name: 'Morgan Prospect (Demo)',
      email: 'prospect.demo@unfazed.invalid',
      concern: 'DEMO: Interested in learning about counselling services.',
      source: 'website',
      status: 'new'
    }
  );

  console.log('Demo lead ready.');

  console.log('\n====================================');
  console.log('UNFAZED DEMO DATA SEEDED SUCCESSFULLY');
  console.log('====================================');
  console.log('Database: unfazed_dev');
  console.log('Therapist email:', DEMO_EMAIL);
  console.log('Therapist slug:', DEMO_SLUG);
  console.log('Clients:', clients.length);
  console.log('Sessions:', sessions.length);
  console.log('Payments:', sessions.length);
  console.log('All seeded records are fictional.');
}

async function main() {
  try {
    await seedDemoData();
  } catch (error) {
    console.error('\nDemo seeding failed:', error.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

main();
