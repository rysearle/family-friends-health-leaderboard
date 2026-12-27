export const APP_NAME = "Outstepped";
export const TAGLINE = "The health and fitness leaderboard for your family and friends.";
export const PROVIDER_NAME: Record<string, string> = { whoop: "Whoop", oura: "Oura", fitbit: "Fitbit", garmin: "Garmin", apple: "Apple Health" };
/** What a page says after a form or a sign-in sends someone back to it with ?m= */
export const MESSAGE: Record<string, string> = {
  connected: "Connected. Your last 40 days are in.",
  nosync: "Connected, but your data hasn’t come through yet. It will be tried again automatically.",
  badkey: "Garmin didn’t accept that key. Copy it again, or make a new one.",
  garmindown: "Garmin isn’t answering. Try again in a few minutes.",
  expired: "That sign-in took too long. Please connect again.",
  declined: "You didn’t finish connecting, so nothing was shared.",
  failed: "The sign-in didn’t go through. Please connect again.",
  partial: "Google didn’t share everything the board needs. Connect again and tick every box on Google’s page.",
  disconnected: "Disconnected. Your numbers have been deleted from this app.",
  saved: "Saved.",
  noname: "Add a name first.",
  nametaken: "Someone else already uses that name, so nothing was saved.",
  newlink: "Here’s your new link. The old one has stopped working.",
  removed: "Removed. The invite link has changed too, so they can’t use the old one.",
  many: "You’re in as many pods as we allow. Leave one first.",
  looktaken: "Someone else just picked that look, so nothing was saved. Choose another.",
};
/** Reactions to a win, with what a screen reader says. */
export const CHEERS = [["🔥", "Fire"], ["👏", "Clapping"], ["💪", "Strong"], ["😂", "Laughing"]] as const;
