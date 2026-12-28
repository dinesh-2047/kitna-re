"use client";
import { useState, useEffect } from "react";
import { Landing, Access, request } from "@/components/public";
import { Toaster, toast } from "sonner";
import { initialiseAppWindow } from "@/lib/app-mode";
import { getSession } from "next-auth/react";
import { Lock } from "@/features/lock";
import Ledger from "@/features/ledger";
import { database, Store } from "@/lib/local";
import { messages, errorText } from "@/lib/messages";
export default function Page() {
  // The service worker serves this same HTML for every navigation. Do not
  // paint the public landing page until the browser confirms the route.
  const [path, set] = useState<string | null>(null),
    [config, configure] = useState({ enabled: false, google: false }),
    [store, connect] = useState<Store>(),
    [name, identify] = useState("");
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      let reloading = false;
      let refreshed = false;
      const hadController = !!navigator.serviceWorker.controller;
      const notifyUpdate = (worker: ServiceWorker) =>
        toast(messages.updateReady, {
          id: "app-update",
          duration: Infinity,
          action: {
            label: messages.updateAction,
            onClick: () => {
              reloading = true;
              worker.postMessage({ type: "SKIP_WAITING" });
            },
          },
        });
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (reloading) {
          if (!refreshed) {
            refreshed = true;
            location.reload();
          }
          return;
        }
        if (!hadController)
          toast.success(messages.offlineReady, {
            position: "bottom-center",
            duration: 1800,
          });
      });
      navigator.serviceWorker
        .register("/sw.js")
        .then((r) => {
          if (r.waiting) notifyUpdate(r.waiting);
          r.addEventListener("updatefound", () => {
            const worker = r.installing;
            worker?.addEventListener("statechange", () => {
              if (
                worker.state === "installed" &&
                navigator.serviceWorker.controller
              )
                notifyUpdate(worker);
              if (
                worker.state === "redundant" &&
                !navigator.serviceWorker.controller
              )
                toast.error(messages.offlineUnavailable);
            });
          });
        })
        .catch(() => toast.error(messages.offlineUnavailable));
    }
    const page = location.pathname.split("/")[1];
    const { launched, app } = initialiseAppWindow();
    if (app && ["", "features", "faq"].includes(page)) {
      location.replace("/login");
      return;
    }
    if (!page) {
      set("");
      return;
    }
    if (["features", "faq"].includes(page)) {
      location.replace("/#" + page);
      return;
    }
    if (["demo", "welcome"].includes(page)) {
      location.replace("/login");
      return;
    }
    // Only a launcher visit may resume an existing ledger. Explicit /login
    // visits (including expired sessions) must stay on the login screen.
    const cachedOwner =
      localStorage.owner && !["guest", "demo"].includes(localStorage.owner)
        ? localStorage.owner
        : "";
    const resume = launched && !!cachedOwner;
    if (
      !resume &&
      [
        "login",
        "register",
        "reset-password",
        "forgot-password",
        "verify",
        "about",
        "contact",
        "privacy",
        "terms",
      ].includes(page)
    ) {
      request("account")
        .then(configure)
        .catch(() => {})
        .finally(() => set(page));
      return;
    }
    if (!resume) set(page);
    async function start() {
      let owner = cachedOwner;
      if (navigator.onLine) {
        try {
          const cfg = await request("account");
          if (!cfg.enabled) {
            location.replace("/login");
            return;
          }
          const session = await getSession();
          if (session?.user) {
            owner = session.user.id!;
            identify(session.user.name || "");
            localStorage.owner = owner;
          } else {
            delete localStorage.owner;
            location.replace("/login");
            return;
          }
        } catch {
          if (!owner) {
            location.replace("/login");
            return;
          }
          toast.info(messages.usingDeviceCopy);
        }
      } else if (!owner) {
        location.replace("/login");
        return;
      }
      if (resume) {
        history.replaceState(null, "", "/dashboard");
        set("dashboard");
      }
      connect(database(owner));
    }
    start().catch((e) => toast.error(errorText(e)));
  }, []);
  return (
    <>
      <Toaster richColors position="top-center" />
      {path === null ? (
        <div role="status" className="center">
          <img src="/mark.svg" width="52" height="52" alt="Opening kitna-re" />
        </div>
      ) : path === "" ? (
        <Landing />
      ) : store ? (
        <Lock store={store}>
          <Ledger store={store} path={path} username={name} />
        </Lock>
      ) : [
          "people",
          "dashboard",
          "transactions",
          "reminders",
          "groups",
          "trips",
          "backup",
          "reports",
          "help",
          "settings",
          "notifications",
          "shared-ledgers",
          "admin",
        ].includes(path) ? (
        <div className="center">Opening your ledger…</div>
      ) : (
        <Access page={path} {...config} />
      )}
    </>
  );
}
