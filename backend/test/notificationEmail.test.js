const test = require('node:test');
const assert = require('node:assert/strict');
const { configuration, initialDelivery, sendEmail, kickEmailWorker } = require('../services/notificationEmail');
const { Notification } = require('../models');
const env = { EMAIL_ENABLED: 'true', BREVO_API_KEY: 'test-key', BREVO_SENDER_EMAIL: 'verified@example.com',
  EMAIL_TEST_RECIPIENT: 'sxs230393@utdallas.edu', APP_URL: 'https://example.com' };
const notification = { recipient_email: 'faculty@example.edu', message: 'Your observation was scheduled.', email_delivery: initialDelivery(env) };

test('configuration requires explicit enablement and a valid email destination', () => {
  assert.equal(configuration(env).ready, true);
  assert.equal(configuration({ ...env, EMAIL_ENABLED: 'false' }).ready, false);
  assert.equal(configuration({ ...env, EMAIL_TEST_RECIPIENT: 'invalid-address' }).ready, false);
  assert.equal(initialDelivery({}).status, 'disabled');
  assert.equal(configuration(env).destination, 's***@utdallas.edu');
  assert.equal(JSON.stringify(configuration(env)).includes('test-key'), false);
});

test('Brevo always receives the configured test inbox, with the notification text', async () => {
  let body;
  const result = await sendEmail(notification, { env, fetchImpl: async (url, options) => {
    assert.equal(url, 'https://api.brevo.com/v3/smtp/email');
    assert.equal(options.headers['api-key'], env.BREVO_API_KEY);
    body = JSON.parse(options.body);
    return { ok: true, json: async () => ({ messageId: 'provider-id' }) };
  } });
  assert.deepEqual(body.to, [{ email: 'sxs230393@utdallas.edu' }]);
  assert.match(body.textContent, /Your observation was scheduled/);
  assert.deepEqual(result, { status: 'accepted', message_id: 'provider-id' });
});

test('disabled or changed settings never send; rejected and unknown outcomes are distinct', async () => {
  const forbiddenFetch = async () => { throw new Error('must not fetch'); };
  assert.equal((await sendEmail(notification, { env: { ...env, EMAIL_ENABLED: 'false' }, fetchImpl: forbiddenFetch })).status, 'failed');
  assert.equal((await sendEmail(notification, { env: { ...env, EMAIL_TEST_RECIPIENT: 'new@gmail.com' }, fetchImpl: forbiddenFetch })).status, 'failed');
  for (const [status, expected] of [[401, 'failed'], [429, 'failed'], [503, 'uncertain']]) {
    assert.equal((await sendEmail(notification, { env, fetchImpl: async () => ({ ok: false, status }) })).status, expected);
  }
  assert.equal((await sendEmail(notification, { env, fetchImpl: async () => { throw new Error('timeout'); } })).status, 'uncertain');
});

test('worker claims queued messages once and persists provider results', async (t) => {
  for (const [key, value] of Object.entries(env)) { const old = process.env[key]; process.env[key] = value;
    t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old; }); }
  const oldFetch = global.fetch;
  const originals = { updateMany: Notification.updateMany, findOneAndUpdate: Notification.findOneAndUpdate, updateOne: Notification.updateOne };
  t.after(() => { global.fetch = oldFetch; Object.assign(Notification, originals); });
  let claimed = false, sends = 0, saved;
  Notification.updateMany = async (filter) => { assert.equal(filter['email_delivery.status'], 'sending'); };
  Notification.findOneAndUpdate = (filter, update) => {
    assert.equal(filter['email_delivery.status'], 'queued');
    assert.equal(update.$set['email_delivery.status'], 'sending');
    return { lean: async () => { if (claimed) return null; claimed = true; return { ...notification, _id: 'notification-id' }; } };
  };
  Notification.updateOne = async (filter, update) => { assert.equal(filter['email_delivery.status'], 'sending'); saved = update.$set; };
  global.fetch = async () => { sends++; return { ok: true, json: async () => ({ messageId: 'accepted-id' }) }; };
  await Promise.all([kickEmailWorker(), kickEmailWorker(), kickEmailWorker()]);
  assert.equal(sends, 1);
  assert.equal(saved['email_delivery.status'], 'accepted');
  await kickEmailWorker();
  assert.equal(sends, 1);
});
