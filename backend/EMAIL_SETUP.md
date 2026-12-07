# Brevo test inbox notifications

This branch starts from main commit 93315dd. Emails are integrated into the existing Express API: no separate email server or frontend proxy is required.

## Fill these backend settings

In `backend/.env` locally, or the Render **backend web service → Environment**, set:

```dotenv
EMAIL_ENABLED=true
BREVO_API_KEY=YOUR_BREVO_API_KEY
BREVO_SENDER_EMAIL=YOUR_VERIFIED_BREVO_SENDER
BREVO_SENDER_NAME=Assessment Helper
EMAIL_TEST_RECIPIENT=sxs230393@utdallas.edu
APP_URL=https://cs-4485-assessment-helper-1.onrender.com
```

Keep the existing MONGODB_URI, JWT_SECRET and other settings. For local development, APP_URL should be your frontend URL (usually http://localhost:5173). Never place these secrets in frontend variables or commit `.env`.

1. In Brevo, register and verify a sender; create an API key for transactional email.
2. Fill the settings above. The sender must match the sender verified in Brevo. The recipient must be your test inbox.
3. Restart the local backend (`npm run backend:dev`) or save/redeploy the Render backend. Start the local frontend with `npm run dev` if needed.
4. Sign in as an Assessment Committee member and open **Deadlines → Email notifications**.
5. Click **Check connection**. This checks reachability and configuration, not whether Brevo accepts the key or sender.
6. Click **Send test email**. The button queues a real email and an in-app test notification. Tests are limited to one per minute per backend process.
7. Watch the status refresh, then check your email inbox (including spam) and Brevo transactional logs. `accepted` means Brevo accepted the request; it does not prove delivery.
8. Perform a workflow action that creates a notification, such as sending observer requests or updating deadlines. Each newly created inbox notification gets an email copy, all routed to the configured test inbox. An action notifying several professors will create several copies.

## Behavior

- Existing inbox records are not emailed retroactively. Notifications created while email is disabled/incomplete are marked `disabled` and are not sent later.
- Inbox notification and email queue are saved together in MongoDB. Refreshing the UI does not resend them.
- The backend atomically claims queued messages, sends them in batches, and checks every 30 seconds. A free Render service processes the queue while running and resumes queued work after waking.
- API rejections are `failed`. Timeouts/server failures or stale interrupted sends are `uncertain`. Neither is automatically retried, avoiding duplicate email when a request's outcome is unknown. Inspect Brevo logs before manually creating another test.
- Settings changes that alter the recipient prevent an old queued message from going to a different address.
- Email failures do not remove inbox notifications or fail the original workflow action.
- The committee-only panel shows the latest 20 queue entries. Settings/status and test endpoints require authentication and committee membership. Credentials are never returned.
- This implementation intentionally sends only to one test inbox. Sending to real professors and verified delivery webhooks are separate future changes.

## Render deployment

The existing Render services follow main. This local branch will not change the live site until it is pushed and explicitly selected for deployment or merged into main. Both frontend and backend must deploy this branch for its panel and routes to work together. Keep the existing `/api/*` rewrite to the backend.

Reference: https://developers.brevo.com/docs/send-a-transactional-email

## Notification email formatting

All backend notification types use the same verified sender, with a subject based on the event, the unchanged inbox message, and an Open Assessment Helper button. All copies still go exclusively to EMAIL_TEST_RECIPIENT.

Due/overdue signup reminders are now persisted when a professor loads their inbox data (including dashboard polling). Each professor gets at most one reminder per term and due status. This is not a scheduled all-faculty mailing: professors who never open the app do not trigger this reminder. Automatic approaching/passed-deadline notices are not part of this change.

## Merge/deployment notes

- Deadline broadcasts keep an individual in-app record for each participant, but create only **one summary email** per update for the configured test inbox. Other copies show `skipped`. Saving unchanged deadlines does not broadcast again. Existing queued messages are not rewritten.
- Due reminder checks run in the background, at most once per professor every five minutes per backend process. They query that professor's sections/history. Failures do not block the inbox; a later poll retries. The persisted reminder ID prevents duplicate reminders across server restarts/processes.
- The UTD receiver, sender, API key and enable flag must be configured separately on Render's backend; local `.env` is not deployed. Missing settings disable email without disabling the app. Set APP_URL to the deployed frontend URL.
- Deployment does not resend old disabled/failed/uncertain records. Inspect Brevo logs for uncertain outcomes before creating another copy.
- Before production, run the optional database integration suite against a disposable local test database using MONGODB_URI_TEST. Never point this test at the shared Atlas database: the suite wipes its test database.
