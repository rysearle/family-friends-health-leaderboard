# Fitbit setup

Fitbit's own API closed in November 2026. Its data now comes through the Google Health API, so you need a free Google Cloud project.

1. Open https://console.cloud.google.com and create a project.
2. In **APIs & Services > Library**, find **Google Health API** and turn it on.
3. In **Google Auth Platform**, choose **Get started**. Give the app a name and a support email, and pick **External**.
4. Under **Data Access**, add these three scopes:
   - `https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly`
   - `https://www.googleapis.com/auth/googlehealth.sleep.readonly`
   - `https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly`
5. Under **Audience**, choose **Publish app** so it says **In production**. Left in Testing, everyone is signed out every 7 days.
   You don't need to send it for verification for up to 100 people.
6. Under **Clients**, create a **Web application** client with the redirect address `https://YOUR-APP/api/oauth/fitbit`.
7. Set `FITBIT_CLIENT_ID` and `FITBIT_CLIENT_SECRET` in Vercel, for Production only, and redeploy. The Fitbit option appears once both are set.
8. If your database is older than this feature, run the "Apple Health and Fitbit" part of `schema.sql` on it.

People need a Google account for Fitbit. Old Fitbit-only logins no longer work with it.
Because the app isn't verified, Google shows a warning first: **Advanced**, then **Go to (your app)**.
