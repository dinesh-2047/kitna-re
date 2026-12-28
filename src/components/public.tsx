import {
  ArrowRight,
  Download,
  ArrowUpRight,
  Menu,
  X,
  WifiOff,
  Users,
  ShieldCheck,
  Clock3,
  IndianRupee,
  Smartphone,
  Check,
} from "lucide-react";
import { inApp } from "@/lib/app-mode";
import { useState } from "react";
import { signIn } from "next-auth/react";
import { toast } from "sonner";
import { messages, errorText } from "@/lib/messages";
export function Brand({ appHref = "/login" }: { appHref?: string }) {
  return (
    <a href={inApp() ? appHref : "/"} className="brand">
      <img width="42" height="42" src="/mark.svg" alt="" />
      kitna-re<span>.</span>
    </a>
  );
}
type Prompt = Event & { prompt: () => Promise<void> };
let install: Prompt | undefined;
if (typeof window !== "undefined")
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    install = e as Prompt;
  });
export function Install() {
  return (
    <button
      onClick={async () => {
        if (install) {
          await install.prompt();
          install = undefined;
          return;
        }
        await navigator.storage?.persist?.();
        toast.info(messages.installHint, { duration: 10000 });
      }}
    >
      <Smartphone /> Install app
    </button>
  );
}
const features = [
  [
    Users,
    "Personal ledgers",
    "Give each friend, customer or roommate a page. They don’t need an account.",
  ],
  [
    Clock3,
    "Gentle reminders",
    "Choose a date, write a message and share it when you’re ready.",
  ],
  [
    IndianRupee,
    "Shared expenses",
    "Split rent or a weekend trip and see who pays whom.",
  ],
  [
    ShieldCheck,
    "Your choice",
    "Sign in to sync across devices and export a backup anytime.",
  ],
] as const;
function AndroidDownload() {
  return (
    <a
      className="btn outline apk-download"
      href="/downloads/kitna-re.apk"
      download="kitna-re.apk"
      type="application/vnd.android.package-archive"
    >
      <Download aria-hidden="true" /> Download APK
    </a>
  );
}

export function Landing() {
  const [open, toggle] = useState(false);
  return (
    <main className="site">
      <header>
        <nav className="wrap line">
          <Brand />
          <div
            className={"links " + (open ? "opened" : "")}
            onClick={() => toggle(false)}
          >
            {["Features", "How it works", "Offline mode", "FAQ"].map((v, i) => (
              <a key={v} href={"/#" + ["features", "how", "offline", "faq"][i]}>
                {v}
              </a>
            ))}
            <a className="mobile" href="/login">
              Log in
            </a>
          </div>
          <div className="cluster">
            <a className="desk" href="/login">
              Log in
            </a>
            <a className="btn black" href="/register">
              Get started <ArrowUpRight />
            </a>
            <button
              className="mobile"
              aria-label="Menu"
              onClick={() => toggle(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </nav>
      </header>
      <section className="hero wrap">
        <div>
          <div className="badge">
            <span />
            Personal money & udhaar tracker
          </div>
          <h1>
            Kitna lena hai?
            <br />
            Kitna{" "}
            <em>
              dena
              <svg viewBox="0 0 240 28" preserveAspectRatio="none">
                <path
                  d="M3 22Q92 -4 235 8Q240 11 231 14Q105 10 10 28Z"
                  fill="#a1e83c"
                />
                <path
                  d="M39 27Q118 12 230 18"
                  fill="none"
                  stroke="#a1e83c"
                  strokeWidth="4"
                />
              </svg>
            </em>{" "}
            hai?
          </h1>
          <p>
            Track money you lend, borrow and repay. Keep every transaction
            organized, even without an internet connection.
          </p>
          <div className="cluster actions">
            <a className="btn lime" href="/register">
              Get started free <ArrowRight />
            </a>
            <AndroidDownload />
          </div>
          <div className="points">
            <span>
              <Check /> Free to use
            </span>
            <span>
              <Check /> Works offline
            </span>
            <span>
              <Check /> Cloud sync
            </span>
          </div>
        </div>
        <div className="art">
          <img
            width="620"
            height="510"
            src="/buddies.svg"
            alt="A smiling rupee note and coin running together"
          />
        </div>
      </section>
      <div className="strip">
        <div>
          {Array.from({ length: 4 }, () => [
            "Dosti apni, hisab apna",
            "Every rupee remembered",
            "Hisab rakho, tension nahi",
            "Never forget who owes what",
          ])
            .flat()
            .map((s, i) => (
              <span key={i}>
                <svg viewBox="0 0 40 40">
                  <path
                    d="M20 1v38M1 20h38M7 7l26 26M33 7L7 33"
                    stroke="currentColor"
                    strokeWidth="6"
                  />
                </svg>
                {s}
              </span>
            ))}
        </div>
      </div>
      <section className="wrap block" id="features">
        <div className="caption">Features</div>
        <h2>Every rupee remembered.</h2>
        <div className="tiles">
          {features.map(([Icon, title, desc]) => (
            <article className="panel" key={title}>
              <Icon />
              <h3>{title}</h3>
              <p>{desc}</p>
            </article>
          ))}
        </div>
      </section>
      <section id="how" className="wrap block">
        <div className="caption">How it works</div>
        <h2>From “I’ll pay you back” to “hisab barabar.”</h2>
        <div className="tiles">
          {[
            [
              "1. Add a person",
              "Create a page for each friend, customer or roommate.",
            ],
            [
              "2. Log every entry",
              "Record what you lend, borrow or repay—even offline.",
            ],
            [
              "3. Settle balances",
              "Settle in full or in parts and export statements anytime.",
            ],
          ].map(([heading, desc]) => (
            <article className="panel" key={heading}>
              <h3>{heading}</h3>
              <p>{desc}</p>
            </article>
          ))}
        </div>
        <a href="/register" className="btn black">
          Get started <ArrowRight />
        </a>
      </section>
      <section className="wrap block" id="offline">
        <WifiOff />
        <h2>No signal? No problem.</h2>
        <p>
          Open once online and let the app finish caching. Your ledger lives in
          this browser, so you can add entries even in airplane mode. Back up
          regularly to protect against device loss.
        </p>
        <h3>kitna-re for Android</h3>
        <p>
          Download the APK on your Android phone. Open the file to install it,
          then sign in online once before using your ledger offline.
        </p>
        <AndroidDownload />
      </section>
      <section className="wrap block" id="faq">
        <h2>FAQs</h2>
        {[
          [
            "Can I start for free?",
            "Yes. Create a free account to track and sync your ledger.",
          ],
          [
            "Can I send money?",
            "You can share UPI requests. Verify payment yourself before recording a repayment.",
          ],
          [
            "What happens if I clear browser data?",
            "Unsynced changes will be lost. Sync or export a backup first.",
          ],
        ].map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
        <a className="btn lime" href="/register">
          Get started free <ArrowRight />
        </a>
      </section>
      <footer className="wrap line">
        <Brand />
        {["About", "Contact", "Privacy", "Terms"].map((t) => (
          <a key={t} href={"/" + t.toLowerCase()}>
            {t}
          </a>
        ))}
      </footer>
    </main>
  );
}
export async function request(path: string, data?: unknown) {
  const r = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : { cache: "no-store" },
  );
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => null))?.message ||
        messages.serviceUnavailable,
    );
  return r.json();
}
const pages: Record<string, string> = {
  about:
    "kitna-re is a personal ledger for loans, repayments and shared expenses.",
  contact:
    "Send feedback through Help in your account or report technical issues on GitHub. Never post financial or personal data publicly.",
  privacy:
    "Signed-in data syncs to the configured database. Shared proposals disclose only what you submit. Browser storage is not encrypted by this app. Use a trusted device. Voice input may use your browser’s remote services.",
  terms:
    "Verify your records and payments independently. This app records balances and does not move money. Keep secure backups. Use only contact information you have permission to store.",
};
const authErrors: Record<string, string> = {
  google_account:
    "This account uses Google sign-in. Continue with Google, or use Forgot password to set a password.",
  unverified_account:
    "Verify your email address first using the link we sent, or register again to get a new link.",
  unverified_google: "Your Google email address must be verified to sign in.",
  suspended: "This account has been suspended.",
  OAuthAccountNotLinked:
    "This email is already registered. Sign in with your original method.",
  AccessDenied:
    "Sign-in was denied. Verify your email or use your original sign-in method.",
};
export function Access({
  page,
  enabled,
  google,
}: {
  page: string;
  enabled: boolean;
  google: boolean;
}) {
  const title: Record<string, string> = {
    register: "Get started",
    login: "Welcome back",
    verify: "Verify email",
    "forgot-password": "Forgot password",
    "reset-password": "Reset password",
  };
  const [busy, set] = useState(false);
  const [notice, setNotice] = useState(() => {
    if (typeof window === "undefined" || page !== "login") return "";
    const code = new URLSearchParams(location.search).get("error");
    return code ? authErrors[code] || "" : "";
  });
  return (
    <div className="center">
      <Brand />
      <div className="panel stack">
        <h2>{title[page] || page}</h2>
        {notice && <p className="notice">{notice}</p>}
        {pages[page] ? (
          <>
            <p>{pages[page]}</p>
            {page === "contact" && (
              <a href="https://github.com/dinesh-2047/kitna-re/issues">
                GitHub issues ↗
              </a>
            )}
          </>
        ) : (
          <>
            {enabled ? (
              <form
                className="stack"
                onSubmit={async (e) => {
                  e.preventDefault();
                  set(true);
                  setNotice("");
                  const fields = Object.fromEntries(
                    new FormData(e.currentTarget),
                  );
                  try {
                    if (page === "login") {
                      const r = await signIn("credentials", {
                        ...fields,
                        redirect: false,
                      });
                      if (r?.error) {
                        const message =
                          (r.code && authErrors[r.code]) ||
                          "Check your credentials and verify your email. Too many attempts may temporarily block login.";
                        setNotice(message);
                        throw Error(message);
                      }
                      location.replace("/dashboard");
                      return;
                    }
                    const [email, token] = location.hash.slice(1).split("|");
                    const result = await request("account", {
                      action: page,
                      email: decodeURIComponent(email),
                      token,
                      ...fields,
                    });
                    toast.success(result.message);
                    location.assign("/login");
                  } catch (e) {
                    toast.error(errorText(e));
                  } finally {
                    set(false);
                  }
                }}
              >
                {page === "register" && (
                  <label>
                    Name
                    <input name="name" required />
                  </label>
                )}
                {!["verify", "reset-password"].includes(page) && (
                  <label>
                    Email
                    <input type="email" name="email" required />
                  </label>
                )}
                {page !== "forgot-password" && (
                  <label>
                    Password
                    <input
                      name="password"
                      type="password"
                      minLength={6}
                      required
                    />
                  </label>
                )}
                <button className="black" disabled={busy}>
                  {page === "login"
                    ? "Log in"
                    : page === "register"
                      ? "Create account"
                      : title[page]}
                </button>
                {google && (
                  <button
                    type="button"
                    onClick={() =>
                      signIn("google", { redirectTo: "/dashboard" })
                    }
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                      />
                    </svg>
                    Continue with Google
                  </button>
                )}
                {page === "login" && (
                  <a href="/forgot-password">Forgot password?</a>
                )}
              </form>
            ) : (
              <p>
                Cloud accounts are unavailable right now. Please try again
                later.
              </p>
            )}
            <a href={page === "login" ? "/register" : "/login"}>
              {page === "login"
                ? "Create an account →"
                : "Already registered? Log in →"}
            </a>
          </>
        )}
      </div>
    </div>
  );
}
