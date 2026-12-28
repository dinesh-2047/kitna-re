export const messages = {
  updateReady: "A new version is available",
  updateAction: "Refresh",
  offlineReady: "Ready to use offline",
  offlineUnavailable:
    "Offline mode couldn't be set up. You can still use the app online.",
  usingDeviceCopy: "You're offline. Showing entries saved on this device.",
  saved: "Saved",
  settled: "Hisab barabar!",
  copied: "Copied to clipboard",
  syncing: "Syncing…",
  synced: "Synced",
  offline: "Offline",
  syncForbidden: "Couldn't sync. Refresh the page and try again.",
  syncFailed: "Couldn't sync right now. We'll try again shortly.",
  loginRequired: "Sign in again to sync",
  syncBeforeAction: "Please wait for pending changes to finish syncing first.",
  installHint:
    "On iPhone, tap Share → Add to Home Screen. On Android or desktop, open the browser menu → Install app.",
  contactPickerUnavailable: "Contacts couldn't be opened on this device.",
  voiceUnavailable:
    "Voice input isn't supported in this browser. Type your entry instead.",
  voiceFailed: "Couldn't hear that clearly. Please try again.",
  removeGroupsFirst: "Remove this person from groups first.",
  incorrectPin: "Incorrect PIN. Please try again.",
  pinsMismatch: "PINs don't match.",
  deviceUnlockEnabled: "Device unlock turned on.",
  deviceUnlockUnavailable:
    "Couldn't turn on device unlock. You can keep using your PIN.",
  pinFallback: "Couldn't verify with your device. Enter your PIN instead.",
  importComplete: "Import complete",
  feedbackSent: "Thanks! Your feedback was sent.",
  storageProtected: "Your browser will try to keep your saved data safe.",
  storageNotProtected:
    "Couldn't protect device storage. Download backups regularly.",
  serviceUnavailable: "Couldn't reach the server right now. Please try again.",
  genericError: "Something went wrong. Please try again.",
} as const;

const exactErrorMap: Record<string, string> = {
  "Login required": messages.loginRequired,
  "Sync forbidden": messages.syncForbidden,
  "Sync failed": messages.syncFailed,
  "More records to sync":
    "Still syncing your remaining entries. Tap Sync to continue.",
  "Invalid origin": "Request couldn't be verified. Refresh and try again.",
  "Configure MongoDB first": messages.serviceUnavailable,
  "Invalid version": "This entry was updated elsewhere. Reopen to review.",
  "Record changed. Reopen to review.":
    "This entry changed since you opened it. Reopen to review.",
  "Unknown person": "Please select a valid person first.",
  "Account missing": "Your account couldn't be found. Please sign in again.",
};

export function errorText(error: unknown, fallback: string = messages.genericError) {
  const raw = (error instanceof Error ? error.message : String(error))
    .replace(/^(?:Error|TypeError|SyntaxError|DOMException):\s*/, "")
    .trim();
  if (!raw) return fallback;
  if (raw in exactErrorMap) return exactErrorMap[raw];
  if (raw.includes("Quota reached")) return raw;
  if (/QuotaExceeded/i.test(raw))
    return "Device storage is full. Export a backup and free up some space.";
  if (/Failed to fetch|NetworkError|Load failed/i.test(raw))
    return "Connection lost. Check your internet and try again.";
  if (/timeout|aborted/i.test(raw))
    return "The request took too long. Please try again.";
  return raw.slice(0, 220);
}

