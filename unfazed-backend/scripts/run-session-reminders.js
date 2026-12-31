import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../src/config/db.js';
import { sendSessionReminders } from '../src/services/reminderService.js';

async function run() {
  let exitCode = 0;

  try {
    await connectDB();

    const result = await sendSessionReminders();
    console.log('Reminder job result:', result);

    if (!result.success) {
      exitCode = 1;
    }
  } catch (error) {
    console.error('Reminder job failed:', error.message);
    exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    console.log('MongoDB connection closed.');
  }

  process.exitCode = exitCode;
}

run();
