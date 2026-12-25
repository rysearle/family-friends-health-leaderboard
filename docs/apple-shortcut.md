# The Apple Health shortcut

Build this once on an iPhone, then share it by link. It takes about 15 minutes.

First, in iPhone Settings, open Apps, Shortcuts, Advanced and turn on **Allow Sharing Large Amounts of Data**.

## Build it

Make a new shortcut called **Leaderboard** and add these actions in order.

1. **Text.** Put your key from the leaderboard's settings in it.
2. **Find Health Samples.** Type is Steps, Start Date is in the last 7 days. Leave Group By and Limit off.
3. **Find Health Samples.** Type is Sleep, Start Date is in the last 7 days.
4. **Find Health Samples.** Type is Heart Rate Variability, Start Date is in the last 30 days.
5. **Find Health Samples.** Type is Resting Heart Rate, Start Date is in the last 30 days.
6. **Get Contents of URL.** Use `https://YOUR-APP/api/apple`, then open its options:
   - Method: POST
   - Headers: `Authorization` set to `Bearer `, a space, then the Text from action 1
   - Request Body: JSON, with the fields below, all of type Text
7. **Show Result**, showing Contents of URL.

Rename each result as you go (Steps, Sleep, HRV, Resting) so they are easy to tell apart.

| Field | Variable | Detail to pick |
| --- | --- | --- |
| `steps_start` | Steps | Start Date |
| `steps_end` | Steps | End Date |
| `steps_value` | Steps | Value |
| `steps_source` | Steps | Source |
| `sleep_start` | Sleep | Start Date |
| `sleep_end` | Sleep | End Date |
| `sleep_value` | Sleep | Value |
| `hrv_start` | HRV | Start Date |
| `hrv_value` | HRV | Value |
| `rhr_start` | Resting | Start Date |
| `rhr_value` | Resting | Value |

To pick a detail, tap the variable once it is in the field. For every date, also set Date Format to **ISO 8601** and turn on
**Include ISO 8601 Time**.

Run it. The first time, allow it to read each type of Health data and to contact the leaderboard. It should reply
"Saved to the leaderboard" with a count for each stat. If something is wrong, the reply says which field to fix.

## Share it

1. Open the shortcut's details, then Setup, and add an **Import Question** for the Text in action 1, such as "Paste your
   leaderboard key". Clear your own key from its default answer.
2. Share the shortcut and choose Copy iCloud Link.
3. Set `APPLE_SHORTCUT_URL` to that link in Vercel and redeploy. It then appears in everyone's settings.

**Check your key isn't in the shared copy** by opening the link before you send it. If it is, make a new key.

## Run it automatically

In Shortcuts, open Automation and add one for **App**. Pick an app that gets opened a few times a day, choose Is Opened and
Run Immediately, and pick this shortcut. Then delete Show Result from the shortcut so it stays quiet.

Don't use a time of day. An iPhone can't read Health data while it is locked, so those runs usually send nothing.

## How the numbers are worked out

- An iPhone and an Apple Watch both count the same walk, so the Watch is used first and other devices only fill its gaps.
- Sleep is the longest stretch that ended that day, counting Core, Deep, REM and Asleep. Sleep stage names have to be in English.
- HRV and resting heart rate are the day's average. Apple measures HRV differently from the others, which doesn't matter
  here because it is only compared with that person's own usual.
