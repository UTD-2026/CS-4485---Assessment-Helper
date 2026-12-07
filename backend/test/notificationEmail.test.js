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
  assert.match(body.htmlContent, /Your observation was scheduled/);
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

const { emailTemplate } = require('../services/emailTemplate');
test('email templates escape message markup and cover every notification type', () => {
  for (const type of ['deadline', 'request', 'assignment', 'schedule', 'evaluation', 'completed', 'missed', 'list', 'survey', 'rank_change', 'committee', 'email-test', 'due']) {
    const result = emailTemplate({ type, message: '<script>bad</script>', recipient_email: 'faculty@example.edu' }, 'https://example.com');
    assert.ok(!result.subject.includes('New notification'));
    assert.ok(!result.htmlContent.includes('<script>'));
    assert.match(result.htmlContent, /&lt;script&gt;/);
    assert.match(result.htmlContent, /Open Assessment Helper/);
  }
  assert.throws(() => emailTemplate({}, 'javascript:alert(1)'));
});

const { createScheduler } = require('../services/dueNotification');
test('due reminder scheduler coalesces polls, throttles checks and contains failures', async () => {
  let calls = 0, clock = 1000000, finish;
  const schedule = createScheduler(async () => { calls++; await new Promise(resolve => { finish = resolve; }); }, () => clock);
  const user = { email: 'faculty@example.edu' };
  const first = schedule(user);
  assert.equal(schedule(user), first);
  await Promise.resolve();
  assert.equal(calls, 1);
  finish(); await first;
  await schedule(user);
  assert.equal(calls, 1);
  clock += 300001;
  const second = schedule(user); await Promise.resolve(); finish(); await second;
  assert.equal(calls, 2);
  const failing = createScheduler(async () => { throw new Error('missing cycle or database failure'); });
  await assert.doesNotReject(() => failing(user));
  assert.equal(failing({ ...user, is_ac_member: true }), undefined);
});

test('deadline broadcasts retain every inbox notification but queue only one summary email', async (t) => {
  const oldEnabled = process.env.EMAIL_ENABLED;
  process.env.EMAIL_ENABLED = 'false';
  const original = Notification.insertMany;
  t.after(() => { Notification.insertMany = original; if (oldEnabled === undefined) delete process.env.EMAIL_ENABLED; else process.env.EMAIL_ENABLED = oldEnabled; });
  let records;
  Notification.insertMany = async docs => { records = docs; };
  const { notify } = require('../services/notifications');
  await notify(['a@example.edu', 'b@example.edu', 'a@example.edu'], 'Deadlines updated.', 'deadline');
  assert.equal(records.length, 2);
  assert.equal(records[0].email_delivery.summary_count, 2);
  assert.equal(records[1].email_delivery.status, 'skipped');
  assert.ok(records.every(r => r.message === 'Deadlines updated.'));
  const rendered = emailTemplate(records[0], 'https://example.com');
  assert.match(rendered.htmlContent, /notified 2 cycle participant/);
  await notify(['a@example.edu', 'b@example.edu'], 'Observer request.', 'request');
  assert.ok(records.every(r => r.email_delivery.status !== 'skipped'));
});

test('saving unchanged deadlines returns normally without saving or broadcasting', async (t) => {
  const { EvaluationCycle } = require('../models');
  const original = EvaluationCycle.findOne;
  t.after(() => { EvaluationCycle.findOne = original; });
  const values = { term: 'Fall 2026', signup_deadline: new Date('2026-12-01'), observation_deadline: new Date('2026-12-10'), feedback_deadline: new Date('2026-12-20') };
  const cycle = { ...values, toObject() { return { ...this }; }, save() { assert.fail('Unchanged deadlines must not be saved'); } };
  EvaluationCycle.findOne = async () => cycle;
  const router = require('../routes/evaluationCycles');
  const route = router.stack.find(layer => layer.route?.path === '/:term' && layer.route.methods.patch).route;
  const handler = route.stack.at(-1).handle;
  let response;
  await handler({ params: { term: 'Fall 2026' }, body: { signup_deadline: '2026-12-01', signup_deadline_time: null } }, { json(value) { response = value; } });
  assert.equal(response.data.signup_deadline, '2026-12-01');
});
