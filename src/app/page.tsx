"use client";
import { useState, useEffect } from "react";
import { Landing, Access, request } from "@/components/public";
import { Toaster, toast } from "sonner";
import { getSession } from "next-auth/react";
import { Lock } from "@/features/lock";
import Ledger from "@/features/ledger";
import { database, Store } from "@/lib/local";
import { messages, errorText } from "@/lib/messages";
export default function Page() {
  const [path, set] = useState(""),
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
    set(page);
    if (!page) return;
    if (["features", "faq"].includes(page)) {
      location.replace("/#" + page);
      return;
    }
    if (["demo", "welcome"].includes(page)) {
      location.replace("/login");
      return;
    }
    if (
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
        .catch(() => {});
      return;
    }
    async function start() {
      let owner =
        localStorage.owner && !["guest", "demo"].includes(localStorage.owner)
          ? localStorage.owner
          : "";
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
      connect(database(owner));
    }
    start().catch((e) => toast.error(errorText(e)));
  }, []);
  return (
    <>
      <Toaster richColors position="top-center" />
      {!path ? (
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
