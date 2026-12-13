
import dotenv from 'dotenv';

dotenv.config();

import connectDB from './src/config/db.js';
import { sendSessionReminders } from './src/services/reminderService.js';

try {
  await connectDB();

  const result = await sendSessionReminders();

  console.log('Reminder job result:', result);

  process.exit(result.success ? 0 : 1);
} catch (error) {
  console.error('Reminder job failed:', error);
  process.exit(1);
}
