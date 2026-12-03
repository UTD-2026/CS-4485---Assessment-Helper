const { Notification } = require('../models');

function configuration(env = process.env) {
  const missing = [];
  if (!env.BREVO_API_KEY?.trim()) missing.push('BREVO_API_KEY');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.BREVO_SENDER_EMAIL || '')) missing.push('BREVO_SENDER_EMAIL');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.EMAIL_TEST_RECIPIENT || '')) missing.push('EMAIL_TEST_RECIPIENT (valid email address)');
  if (!/^https?:\/\//.test(env.APP_URL || '')) missing.push('APP_URL');
  const enabled = env.EMAIL_ENABLED === 'true';
  return { enabled, ready: enabled && !missing.length, missing,
    destination: (env.EMAIL_TEST_RECIPIENT || '').replace(/^(.).*(@.*)$/, '$1***$2') };
}

function initialDelivery(env = process.env) {
  return configuration(env).ready
    ? { status: 'queued', destination: env.EMAIL_TEST_RECIPIENT }
    : { status: 'disabled' };
}

// Only the server configuration controls the actual destination, never faculty or request data.
async function sendEmail(notification, { env = process.env, fetchImpl = fetch } = {}) {
  if (!configuration(env).ready || notification.email_delivery.destination !== env.EMAIL_TEST_RECIPIENT) {
    return { status: 'failed', error: 'Email settings changed. This message was not sent.' };
  }
  try {
    const response = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: env.BREVO_SENDER_EMAIL, name: env.BREVO_SENDER_NAME || 'Assessment Helper' },
        to: [{ email: env.EMAIL_TEST_RECIPIENT }],
        subject: '[DEMO] Assessment Helper notification',
        textContent: `Demo notification for ${notification.recipient_email}\n\n${notification.message}\n\nOpen Assessment Helper: ${env.APP_URL}\n\nThis copy was routed only to the configured test inbox.`,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return {
      status: response.status >= 500 ? 'uncertain' : 'failed',
      error: `Brevo returned HTTP ${response.status}. Check the API key, verified sender and Brevo logs.`,
    };
    const result = await response.json();
    return { status: 'accepted', message_id: result.messageId };
  } catch {
    return { status: 'uncertain', error: 'Request outcome unknown. Check Brevo logs before sending another copy.' };
  }
}

let running;
let timer;
async function drain() {
  if (!configuration().ready) return;
  // A stopped process may have sent a claimed message. Never resend it automatically.
  await Notification.updateMany({ 'email_delivery.status': 'sending',
    'email_delivery.claimed_at': { $lt: new Date(Date.now() - 5 * 60000) } },
  { $set: { 'email_delivery.status': 'uncertain', 'email_delivery.error': 'Sending was interrupted. Check Brevo logs.' } });
  for (let i = 0; i < 10 && configuration().ready; i++) {
    const notification = await Notification.findOneAndUpdate(
      { 'email_delivery.status': 'queued' },
      { $set: { 'email_delivery.status': 'sending', 'email_delivery.claimed_at': new Date() } },
      { sort: { created_at: 1 }, returnDocument: 'after' }
    ).lean();
    if (!notification) break;
    const result = await sendEmail(notification);
    await Notification.updateOne({ _id: notification._id, 'email_delivery.status': 'sending' },
      { $set: Object.fromEntries(Object.entries(result).map(([key, value]) => [`email_delivery.${key}`, value])) });
  }
}

function kickEmailWorker() {
  if (!running) running = drain().catch(() => {
    console.error('Email worker could not update its MongoDB outbox. It will check again later.');
  }).finally(() => { running = null; });
  return running;
}
function startEmailWorker() {
  kickEmailWorker();
  timer = setInterval(kickEmailWorker, 30000);
  timer.unref();
}
async function stopEmailWorker() {
  clearInterval(timer);
  if (running) await running;
}

module.exports = { configuration, initialDelivery, sendEmail, kickEmailWorker, startEmailWorker, stopEmailWorker };
