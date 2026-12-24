/*
 * Tells the owner when errors pile up, by email, using the mail the game already sends. It cannot
 * report the server being gone altogether: that needs a monitor outside it (see deploy/DEPLOY.md).
 */
export const ALERT_AFTER = 10;
export const ALERT_WINDOW_MS = 5 * 60_000;
export const ALERT_QUIET_MS = 60 * 60_000;

export function errorAlerts(send: (subject: string, text: string) => Promise<void>, now: () => number = Date.now) {
  let recent: number[] = [];
  let sentAt = -Infinity;
  return (message: string) => {
    const t = now();
    recent = [...recent.filter((at) => t - at < ALERT_WINDOW_MS), t].slice(-ALERT_AFTER);
    if (recent.length < ALERT_AFTER || t - sentAt < ALERT_QUIET_MS) return;
    sentAt = t;
    void send('Wyrdmere: errors on the game server', `${ALERT_AFTER} errors in the last ${ALERT_WINDOW_MS / 60_000} minutes. The latest: ${message}\n\nCheck https://wyrdmere.co.uk/status and the Fly logs. No more of these for an hour.`)
      // not logged as an error, or a broken mail server would feed itself
      .catch(() => {});
  };
}
