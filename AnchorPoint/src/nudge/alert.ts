let ctx: AudioContext | null = null;

/** Panggil dari klik user supaya browser mengizinkan suara & notifikasi. */
export function unlockAlerts() {
  ctx ??= new AudioContext();
  void ctx.resume();
  if ("Notification" in window && Notification.permission === "default") {
    void Notification.requestPermission();
  }
}

/** Bunyi "ting": level 1 sekali, level 2 dua kali, level 3 tiga kali. */
export function playChime(level: number) {
  if (!ctx) ctx = new AudioContext();
  void ctx.resume();
  for (let i = 0; i < level; i++) {
    const at = ctx.currentTime + i * 0.28;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.2, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.25);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.25);
  }
}

export function showBrowserNotification(title: string, body: string) {
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification(title, { body, tag: "anchorpoint-nudge" });
  }
}
