"use client";
import { useState, useEffect } from "react";
import { Landing, Access, request } from "@/components/public";
import { Toaster, toast } from "sonner";
import { getSession } from "next-auth/react";
import { Lock } from "@/features/lock";
import Ledger from "@/features/ledger";
import { database, Store } from "@/lib/local";
export default function Page() {
  const [path, set] = useState(""),
    [config, configure] = useState({ enabled: false, google: false }),
    [store, connect] = useState<Store>(),
    [name, identify] = useState("");
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker
        .register("/sw.js")
        .then((r) => {
          if (r.waiting) toast("Update ready. Close all tabs to apply.");
          if (!navigator.serviceWorker.controller)
            navigator.serviceWorker.addEventListener(
              "controllerchange",
              () =>
                toast.success("Ready to use offline", {
                  position: "bottom-center",
                  duration: 1800,
                }),
              { once: true },
            );
          r.addEventListener("updatefound", () => {
            const worker = r.installing;
            worker?.addEventListener("statechange", () => {
              if (
                worker.state === "installed" &&
                navigator.serviceWorker.controller
              )
                toast("Update ready. Close all tabs to apply.");
              if (
                worker.state === "redundant" &&
                !navigator.serviceWorker.controller
              )
                toast.error(
                  "Offline cache unavailable. Reload online to retry.",
                );
            });
          });
        })
        .catch(() => toast.error("Offline caching unavailable"));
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
          toast.info("Using local storage");
        }
      } else if (!owner) {
        location.replace("/login");
        return;
      }
      connect(database(owner));
    }
    start().catch((e) => toast.error(String(e)));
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
