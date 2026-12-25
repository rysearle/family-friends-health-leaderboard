"use client";
import { useEffect, useState } from "react";
export function Timezone() {
  const [tz, set] = useState("");
  useEffect(() => set(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  return <input type="hidden" name="timezone" value={tz} readOnly />;
}
