# Brevo personal Gmail notifications

This branch starts from main commit 93315dd. Emails are integrated into the existing Express API: no separate email server or frontend proxy is required.

## Fill these backend settings

In `backend/.env` locally, or the Render **backend web service → Environment**, set:

```dotenv
EMAIL_ENABLED=true
BREVO_API_KEY=YOUR_BREVO_API_KEY
BREVO_SENDER_EMAIL=YOUR_VERIFIED_BREVO_SENDER
BREVO_SENDER_NAME=Assessment Helper
EMAIL_TEST_RECIPIENT=YOUR_PERSONAL_GMAIL@gmail.com
APP_URL=https://cs-4485-assessment-helper-1.onrender.com
```

Keep the existing MONGODB_URI, JWT_SECRET and other settings. For local development, APP_URL should be your frontend URL (usually http://localhost:5173). Never place these secrets in frontend variables or commit `.env`.

1. In Brevo, register and verify a sender; create an API key for transactional email.
2. Fill the settings above. The sender must match the sender verified in Brevo. The recipient must be your personal Gmail.
3. Restart the local backend (`npm run backend:dev`) or save/redeploy the Render backend. Start the local frontend with `npm run dev` if needed.
4. Sign in as an Assessment Committee member and open **Deadlines → Email notifications**.
5. Click **Check connection**. This checks reachability and configuration, not whether Brevo accepts the key or sender.
6. Click **Send test email**. The button queues a real email and an in-app test notification. Tests are limited to one per minute per backend process.
7. Watch the status refresh, then check Gmail (including spam) and Brevo transactional logs. `accepted` means Brevo accepted the request; it does not prove delivery.
8. Perform a workflow action that creates a notification, such as sending observer requests or updating deadlines. Each newly created inbox notification gets an email copy, all routed to the configured Gmail. An action notifying several professors will create several copies.

## Behavior

- Existing inbox records are not emailed retroactively. Notifications created while email is disabled/incomplete are marked `disabled` and are not sent later.
- Inbox notification and email queue are saved together in MongoDB. Refreshing the UI does not resend them.
- The backend atomically claims queued messages, sends them in batches, and checks every 30 seconds. A free Render service processes the queue while running and resumes queued work after waking.
- API rejections are `failed`. Timeouts/server failures or stale interrupted sends are `uncertain`. Neither is automatically retried, avoiding duplicate email when a request's outcome is unknown. Inspect Brevo logs before manually creating another test.
- Settings changes that alter the recipient prevent an old queued message from going to a different address.
- Email failures do not remove inbox notifications or fail the original workflow action.
- The committee-only panel shows the latest 20 queue entries. Settings/status and test endpoints require authentication and committee membership. Credentials are never returned.
- This implementation intentionally sends only to one personal Gmail. Sending to real professors and verified delivery webhooks are separate future changes.

## Render deployment

The existing Render services follow main. This local branch will not change the live site until it is pushed and explicitly selected for deployment or merged into main. Both frontend and backend must deploy this branch for its panel and routes to work together. Keep the existing `/api/*` rewrite to the backend.

Reference: https://developers.brevo.com/docs/send-a-transactional-email
