
import Session from '../models/Session.js';
import { notify } from './notificationService.js';

const TIME_ZONE = 'Asia/Kolkata';

export async function sendSessionReminders() {
  try {
    const now = new Date();

    // Find appointments starting approximately 24 hours from now.
    const reminderStart = new Date(
      now.getTime() + 24 * 60 * 60 * 1000
    );

    const reminderEnd = new Date(
      reminderStart.getTime() + 60 * 60 * 1000
    );

    const sessions = await Session.find({
      startsAt: {
        $gte: reminderStart,
        $lt: reminderEnd
      },
      status: 'booked',
      reminderSent: false
    }).populate('client_id', 'name email');

    let sentCount = 0;

    for (const session of sessions) {
      const client = session.client_id;

      if (!client || !client.email) {
        console.log(
          `Reminder skipped for session ${session._id}: client email unavailable.`
        );
        continue;
      }

      const formattedDate = new Intl.DateTimeFormat('en-IN', {
        timeZone: TIME_ZONE,
        dateStyle: 'long'
      }).format(session.startsAt);

      const formattedTime = new Intl.DateTimeFormat('en-IN', {
        timeZone: TIME_ZONE,
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }).format(session.startsAt);

      const result = await notify('session-reminder', {
        email: client.email,
        subject: 'Reminder: Your Unfazed Therapy Session is Tomorrow',
        message: `Hello ${client.name},

This is a friendly reminder about your upcoming therapy session.

Appointment Details:
Date: ${formattedDate}
Time: ${formattedTime}
Duration: ${session.duration} minutes
Session Type: ${session.type || 'Individual therapy'}

We look forward to seeing you.

Thank you,
Team Unfazed`
      });

      if (result?.queued) {
        session.reminderSent = true;
        session.reminderSentAt = new Date();

        await session.save();
        sentCount++;
      }
    }

    console.log(
      `Session reminder process completed. Emails sent: ${sentCount}`
    );

    return {
      success: true,
      sentCount
    };
  } catch (error) {
    console.error('Session reminder error:', error);

    return {
      success: false,
      error: error.message
    };
  }
}
