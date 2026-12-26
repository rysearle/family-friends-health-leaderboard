import type { Member } from "@/lib/types.ts";

const SHARE = [["steps", "Steps and workouts"], ["sleep", "Sleep"], ["hrv", "HRV"], ["rhr", "Resting heart rate"]] as const;
export function ShareFields({ member }: { member: Member }) {
  return SHARE.map(([k, label]) => <label key={k} className="check"><input type="checkbox" name={k} defaultChecked={member[`share_${k}`]} /><span>{label}</span></label>);
}
