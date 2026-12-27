# Outstepped

The health and fitness leaderboard for your family and friends.

Whoop, Oura, Fitbit, Garmin and Apple Health in one weekly table, for as many groups ("pods") as you like. Next.js, Postgres, no other services.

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
     `offline read:cycles read:sleep read:recovery read:workout`
   - Oura, https://cloud.ouraring.com/oauth/applications: `https://YOUR-APP/api/oauth/oura`, with scopes `personal daily workout`
   - Fitbit is optional and goes through Google: follow [docs/fitbit.md](docs/fitbit.md).
   - Garmin needs no app. Each person makes a Personal API key and pastes it in.
5. Add every variable from `.env.example` to Vercel for Production only (previews then show sample data), with `APP_URL` set to the real address, then redeploy.
6. Open `/admin`, enter `ADMIN_SECRET`, add yourself and open the link. Then invite everyone else from the pod's own page.

## Apple Health

Apple has no online service for Health data, so an iPhone has to send it. Each person makes a key in settings, which can only
add their own data. There are two ways to send it, both to `/api/apple`:

- **An export app.** [Health Auto Export](https://apps.apple.com/app/id1115567069) (paid after a trial) can be set up from
  the settings page in a couple of taps, with one automation for daily stats and one for workouts. [Marrow](https://marrowhealthapp.com) (free) sends the same format, set up by hand.
- **A Shortcut**, built with [docs/apple-shortcut.md](docs/apple-shortcut.md). Free, but fiddly, and it doesn't send workouts.

## How the scoring works

- Weeks run Monday to Sunday and start again at zero.
- Each finished day gives one point each for most steps, most workout minutes and longest sleep, so there are 21 a week. Ties both score.
- A day is finished once it has ended for everyone, wherever they are. Today's steps show, but don't score yet.
- A point needs at least two people with data for that day.
- The steps and sleep rankings use the average over finished days. You need at least half of them to be ranked.
- Workouts are any tracked session, strength included. Walks count as steps instead, and rest, chores and treatments (such as
  a sauna) are left out. Overlapping sessions count once. A session over 6 hours isn't counted,
  because it is nearly always one someone forgot to stop, and the board says so under that person's name. The workout ranking is the week's total, today included.
- For anyone sending workouts, a day without one is 0. Nobody gets the point on a day when no one trained.
- HRV and resting heart rate aren't ranked. Last night's number is compared with that person's own previous 30 days.
  Apple HRV is the average of the last 7 finished days, because Apple Watch readings vary a lot from day to day.

## Pods

- A pod is a group with its own leaderboard, past weeks and reactions. Someone can be in up to 10, and a pod holds up to 20 people.
- People connect one device and choose what to share once. Both apply to every pod they're in.
- Joining takes a pod's invite link. New people give a name and an email, and type in a code. Anyone already in can start pods.
- Whoever starts a pod can rename it, remove people and replace the link. If they leave, whoever has been there longest takes over.
- Only days from the one they joined on can score, so a newcomer can't change results that already stand.
- Fitbit works for up to 100 people without Google verifying the app. Each of them sees a warning page first.
- New Whoop and Oura developer apps can each connect 10 people until those companies approve more.

## Profiles

Everyone can change their own name, shape and colour in settings. Whoever picks first keeps it among the people they share a pod with, and anyone who hasn't picked is
given whatever is left. Tap a name for that person's last 8 weeks, scored with today's data and sharing choices.

## Reactions and the Monday email

- Anyone can react to a day's win, except their own.
- `/api/cron` emails last week's result on Mondays to everyone with an email and a connected device. It holds points and no health
  numbers. People can stop it from the email or in settings. Anyone it couldn't reach is tried once more on Tuesday.

## Updating

Opening the board checks everyone's device, then again every five minutes while it is on screen. Anyone checked in the last
ten minutes is skipped, or in the last minute if you pull down to refresh. The numbers are only as fresh as each person's last sync from their device to its own app.
`vercel.json` also runs one sync a day, so scores stay complete if nobody opens it.

## Security

- Tokens and keys are encrypted with `TOKEN_ENCRYPTION_KEY`, which lives only in the environment.
- People log in with a 6-digit code sent to their email. Codes last 10 minutes, work once, and stop
  after 5 wrong guesses. Each person can get 5 an hour. Needs `RESEND_API_KEY` and `LOGIN_EMAIL_FROM`, such as
  `Outstepped <login@example.com>`.
- Links made in `/admin` log people in, so treat them like passwords. Making a new one signs the old devices out.
- A pod's invite link lets anyone who has it join. Removing someone changes it, and it can only send codes to 30 new addresses a day.
- Stats someone hasn't shared are never sent to the browser.
- Disconnecting deletes that person's numbers. Points from settled weeks stay, and hold no health data.
- A week settles two days after it ends, to allow for late uploads. `/api/cron` then saves who won each day, and nothing changes it.

`npm test` checks the device mappings, scoring and encryption.
