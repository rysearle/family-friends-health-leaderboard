export const isDemo = () => !process.env.DATABASE_URL;

export function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}
export const appUrl = () => env("APP_URL").replace(/\/$/, "");
