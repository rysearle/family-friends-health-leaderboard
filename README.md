# Family leaderboard

Whoop, Oura and Garmin in one weekly table. Next.js, Postgres, no other services.

## See it with sample data

```
npm install
npm run dev
```

With no `DATABASE_URL` set, the app shows invented people and numbers.

## Go live

1. Import this repo into Vercel.
2. Create a Postgres database (Neon works) and copy its connection string.
3. Copy `.env.example` to `.env.local`, fill in `DATABASE_URL`, and run `npm run db:setup`.
4. Register the two developer apps. Redirect addresses must match exactly:
   - Whoop, https://developer-dashboard.whoop.com: `https://YOUR-APP/api/oauth/whoop`, with scopes
     `offline read:cycles read:sleep read:recovery read:body_measurement`
   - Oura, https://cloud.ouraring.com/oauth/applications: `https://YOUR-APP/api/oauth/oura`, with scopes `personal daily`
   - Garmin needs no app. Each person makes a Personal API key and pastes it in.
5. Add every variable from `.env.example` to Vercel for Production only (previews then show sample data), with `APP_URL` set to the real address, then redeploy.
6. Open `/admin`, enter `ADMIN_SECRET`, add each person and send them their link.

## How the scoring works

- It covers the last 7 finished days. Today is left out.
- Steps and sleep rank on the plain average. Naps are left out.
- HRV and resting heart rate rank on the change from your own usual, which is the 30 days before that week.
- Each stat pays 3, 2 and 1 points. Ties share.
- Weight is off until someone turns it on, and is never ranked. Whoop and Oura only give the current profile
  weight, so change over time builds up from the day you connect.

## Updating

`vercel.json` runs one sync a day. Opening the board also refreshes anyone not tried in the last hour.
For more frequent updates, have any scheduler call `GET /api/cron` with `Authorization: Bearer CRON_SECRET`.

## Security

- Tokens and keys are encrypted with `TOKEN_ENCRYPTION_KEY`, which lives only in the environment.
- Invite links are the login, so treat them like passwords. Making a new one signs the old devices out.
- Stats someone hasn't shared are never sent to the browser.
- Disconnecting deletes that person's data.

`npm test` checks the device mappings, scoring and encryption.
