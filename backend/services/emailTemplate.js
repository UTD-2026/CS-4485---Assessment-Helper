// Map workflow event types to readable subjects while retaining the original inbox message.
const titles = {
  deadline: 'Evaluation deadlines updated', request: 'Observer request update',
  assignment: 'Observer assignment confirmed', schedule: 'Observation scheduled',
  evaluation: 'Evaluation update', completed: 'Observation completed',
  missed: 'Observation not held', list: 'Your observer list is ready',
  survey: 'Please complete your feedback survey', rank_change: 'Rank change decision',
  committee: 'Committee action required', 'email-test': 'Email notification test',
  due: 'Please sign up for your evaluation',
};
// Notification messages may include user-entered reasons; escape them before embedding in HTML.
const escape = value => String(value || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function emailTemplate(notification, appUrl) {
  const title = titles[notification.type] || 'New notification';
  const url = new URL(appUrl);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid app URL');
  // Deadline broadcasts share one test-inbox email, with the participant count included.
  const summary = notification.email_delivery?.summary_count;
  const message = summary ? `${notification.message}\n\nThis deadline update notified ${summary} cycle participant(s). This is one summary email for the test inbox.` : notification.message;
  const footer = `Test copy for ${notification.recipient_email}. All notification emails currently go to the configured UTD test inbox.`;
  return {
    subject: `[Assessment Helper] ${title}`,
    htmlContent: `<html><body style="margin:0;background:#f3f4f6;font-family:Arial,sans-serif;color:#172033"><main style="max-width:600px;margin:32px auto;padding:32px;background:white;border-radius:12px"><p style="color:#256357;font-weight:bold">Assessment Helper</p><h1 style="font-size:24px">${escape(title)}</h1><p style="line-height:1.7;white-space:pre-wrap">${escape(message)}</p><p style="margin:28px 0"><a href="${escape(url.href)}" style="background:#256357;color:white;padding:12px 20px;border-radius:6px;text-decoration:none">Open Assessment Helper</a></p><hr style="border:0;border-top:1px solid #ddd"><p style="font-size:12px;color:#667085">${escape(footer)}</p></main></body></html>`,
  };
}
module.exports = { emailTemplate };
