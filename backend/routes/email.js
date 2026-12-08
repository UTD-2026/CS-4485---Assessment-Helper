const express = require('express');
const { Notification } = require('../models');
const { configuration } = require('../services/notificationEmail');
const { notify } = require('../services/notifications');
const router = express.Router();

// Mounted behind authentication and committee authorization; expose statuses, never credentials.
router.get('/status', async (req, res) => {
  const records = await Notification.find({ 'email_delivery.status': { $exists: true } })
    .sort({ created_at: -1 }).limit(20).select('created_at email_delivery.status email_delivery.error email_delivery.message_id').lean();
  res.json({ data: { ...configuration(), records } });
});

let lastTest = 0;
router.post('/test', async (req, res) => {
  if (Object.keys(req.body || {}).length) return res.status(400).json({ error: 'No email addresses or message fields are accepted.' });
  if (!configuration().ready) return res.status(503).json({ error: 'Enable email and complete the missing backend environment variables first.' });
  if (Date.now() - lastTest < 60000) return res.status(429).json({ error: 'Wait one minute before sending another test.' });
  lastTest = Date.now();
  await notify(req.user.email, 'This is a test of Assessment Helper email notifications. Your test inbox is the only delivery destination.', 'email-test');
  res.status(202).json({ data: { message: 'Test queued. Check delivery status, then your email inbox and spam folder.' } });
});

module.exports = router;
