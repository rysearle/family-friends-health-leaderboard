import { connectGarmin, startOAuth } from "@/lib/actions.ts";
import { appUrl } from "@/lib/env.ts";
import { APP_NAME, PROVIDER_NAME } from "@/lib/messages.ts";
import { fitbitReady } from "@/lib/providers/signin.ts";
import { AppleConnect } from "./apple-connect.tsx";
import { Submit } from "./submit.tsx";

export const appleSetup = () => ({
  url: `${appUrl()}/api/apple`,
  shortcut: process.env.APPLE_SHORTCUT_URL?.startsWith("https://www.icloud.com/shortcuts/") ? process.env.APPLE_SHORTCUT_URL : null,
});

/** `only` is for connecting the same service again. `joining` brings people back to the joining steps instead of settings. */
export function DeviceConnect({ only, joining }: { only?: string; joining?: boolean }) {
  const { url: uploadUrl, shortcut } = appleSetup();
  const hidden = joining && <input type="hidden" name="from" value="welcome" />;
  return (
    <div className="stack devices">
        {(["whoop", "oura"] as const).filter((p) => !only || only === p).map((p) => (
          <form key={p} action={startOAuth}><input type="hidden" name="provider" value={p} />{hidden}<Submit busy="Opening…">Connect {PROVIDER_NAME[p]}</Submit></form>
        ))}
        {(!only || only === "fitbit") && fitbitReady() && (
          <details open={only === "fitbit"}>
            <summary>Connect Fitbit</summary>
            <ol className="steps">
              <li>Sign in with the Google account you use for Fitbit. Pixel Watch works too.</li>
              <li>Google will say it hasn’t verified this app, because it’s a small private one. Choose Advanced, then Go to {APP_NAME}.</li>
              <li>Tick every box, then Continue. This app can only read your data, never change it.</li>
            </ol>
            <form action={startOAuth} className="stack"><input type="hidden" name="provider" value="fitbit" />{hidden}<Submit busy="Opening…">Continue with Google</Submit></form>
          </details>
        )}
        {(!only || only === "garmin") && (
          <details open={only === "garmin"}>
            <summary>Connect Garmin</summary>
            <ol className="steps">
              <li>Open <a href="https://connect.garmin.com/app/settings/personalApiToken" target="_blank" rel="noreferrer">Personal API Key</a> in Garmin Connect.</li>
              <li>Create a key that lasts one year, then copy it. Garmin shows it once.</li>
              <li>Paste it here. It can only read your data, and you can delete it in Garmin at any time.</li>
            </ol>
            <form action={connectGarmin} className="stack">
              {hidden}
              <label>Garmin key<input name="key" type="password" required autoComplete="off" /></label>
              <Submit busy="Checking the key…">Connect Garmin</Submit>
            </form>
          </details>
        )}
        {!only && <details><summary>Connect iPhone or Apple Watch</summary><AppleConnect url={uploadUrl} shortcut={shortcut} /></details>}
    </div>
  );
}
