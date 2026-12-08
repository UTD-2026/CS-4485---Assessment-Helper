const { createHash } = require('node:crypto');
const { Notification, CourseSection, Observation } = require('../models');
const { getCurrentTerm, sectionKey } = require('./context');
const { dueStatusFor } = require('./dueStatus');
const { initialDelivery, kickEmailWorker } = require('./notificationEmail');

async function ensureDueNotification(user) {
  if (user.is_ac_member) return;
  const term = await getCurrentTerm();
  if (!term) return;
  // Only load sections and observation history belonging to this professor.
  const sections = await CourseSection.find({ instructor_email: user.email })
    .select('course_code section_number term').lean();
  const keys = sections.map(({ course_code, section_number, term }) => ({ course_code, section_number, term }));
  const observations = keys.length ? await Observation.find({ $or: keys })
    .select('course_code section_number term status observation_date observee_signed_date').lean() : [];
  const own = new Set(sections.map(sectionKey));
  if (observations.some(o => o.term === term && own.has(sectionKey(o)))) return;
  const dates = observations.filter(o => o.status === 'completed')
    .map(o => o.observation_date || o.observee_signed_date).filter(Boolean);
  const status = dueStatusFor(user, dates, term).status;
  if (!['due', 'overdue'].includes(status)) return;
// A stable MongoDB ID makes the upsert idempotent across refreshes and server restarts.
  const id = createHash('sha256').update(`due:${term}:${user.email}:${status}`).digest('hex').slice(0, 24);
  // Insert only once; an existing reminder keeps its original read and email status.
  try {
    await Notification.updateOne({ _id: id }, { $setOnInsert: {
      recipient_email: user.email, type: 'due',
      message: `You are ${status} for an evaluation this cycle. Please sign up a course.`,
      email_delivery: initialDelivery(),
    } }, { upsert: true });
  } catch (error) { if (error.code !== 11000) throw error; }
  kickEmailWorker();
}

// Inbox responses never wait for reminder work. Bound memory and coalesce concurrent polls.
function createScheduler(check = ensureDueNotification, now = Date.now) {
  const checks = new Map();
  return function schedule(user) {
    if (user.is_ac_member) return;
    // Repeated inbox polls share pending work, then wait five minutes before checking again.
    const previous = checks.get(user.email);
    if (previous && (previous.running || now() - previous.at < 300000)) return previous.promise;
    if (checks.size >= 1000) {
      for (const [email, entry] of checks) if (!entry.running) { checks.delete(email); break; }
      if (checks.size >= 1000) return;
    }
    const entry = { at: now(), running: true };
    checks.set(user.email, entry);
    entry.promise = Promise.resolve().then(() => check(user)).catch(() => {
      console.error('Due reminder check failed; inbox remains available. Will retry after five minutes.');
    }).finally(() => { entry.running = false; entry.at = now(); });
    return entry.promise;
  };
}
const scheduleDueNotification = createScheduler();
module.exports = { ensureDueNotification, scheduleDueNotification, createScheduler };
