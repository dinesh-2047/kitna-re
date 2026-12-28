// Keep the launch context across sign-in and full-page navigations in this
// window. It affects navigation only, never authentication or ledger access.
const appKey = "kitna.appWindow";

export function inApp() {
  return (
    typeof window !== "undefined" && sessionStorage.getItem(appKey) === "1"
  );
}

export function initialiseAppWindow() {
  const source = new URLSearchParams(location.search).get("app");
  const launched =
    location.pathname === "/login" &&
    (source === "android" || source === "pwa");
  if (
    launched ||
    matchMedia("(display-mode: standalone)").matches ||
    document.referrer.startsWith("android-app://app.vercel.kitna_re/")
  ) {
    sessionStorage.setItem(appKey, "1");
  }
  return { launched, app: inApp() };
}
