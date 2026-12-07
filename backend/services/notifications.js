// Save inbox notifications and their email work together in MongoDB.
const { Notification, Professor } = require("../models");
const { initialDelivery, kickEmailWorker } = require("./notificationEmail");

async function notify(recipients, message, type = "info") {
  const list = [...new Set([].concat(recipients).filter(Boolean))];
  if (!list.length) return;
  await Notification.insertMany(list.map((recipient_email, index) => ({
    recipient_email, message, type,
    // Demo routing: one email represents a deadline broadcast; every inbox still gets its own record.
    email_delivery: type === 'deadline' && index > 0 ? { status: 'skipped' }
      : { ...initialDelivery(), ...(type === 'deadline' ? { summary_count: list.length } : {}) },
  })));
  kickEmailWorker();
}

/** Send to every Assessment Committee member. */
async function notifyCommittee(message, type = "committee") {
  const members = await Professor.find({ is_ac_member: true }).select("email").lean();
  await notify(members.map((m) => m.email), message, type);
}

module.exports = { notify, notifyCommittee };
