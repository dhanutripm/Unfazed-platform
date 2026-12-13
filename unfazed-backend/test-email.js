import 'dotenv/config';
import { notify } from './src/services/notificationService.js';

const result = await notify('test-email', {
  email: 'dhanutripm@gmail.com',
  subject: 'Unfazed Email Test',
  message: 'Congratulations! Your Unfazed email notifications are working.'
});

console.log(result);
process.exit(0);