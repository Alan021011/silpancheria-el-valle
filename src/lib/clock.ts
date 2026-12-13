// The server writes the times, so screens count against its clock, not the device's.
let skew = 0;

export function syncClock(serverDate: string | null) {
  const server = Date.parse(serverDate ?? "");
  if (server) skew = server - Date.now();
}

export const serverNow = () => Date.now() + skew;
