import {
  ArrowRight,
  ArrowUpRight,
  Play,
  Menu,
  X,
  WifiOff,
  Users,
  ShieldCheck,
  Clock3,
  IndianRupee,
  Smartphone,
  Eye,
  EyeOff,
  Plus,
  Check,
} from "lucide-react";
import { useState } from "react";
import { signIn } from "next-auth/react";
import { toast } from "sonner";
export function Brand() {
  return (
    <a href="/" className="brand">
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
        toast.info(
          "On iPhone, open Share → Add to Home Screen. On Android or desktop, use the browser menu → Install app.",
          { duration: 10000 },
        );
      }}
    >
      <Smartphone /> Install app
    </button>
  );
}
function Preview() {
  const [hide, set] = useState(false),
    [paid, pay] = useState(false);
  return (
    <div className="phone panel">
      <div className="line">
        <Brand />
        <button aria-label="Toggle amounts" onClick={() => set(!hide)}>
          {hide ? <EyeOff /> : <Eye />}
        </button>
      </div>
      <div className="balance">
        <small>Net outstanding</small>
        <h2>{hide ? "••••" : paid ? "+₹3,000" : "+₹4,500"}</h2>
      </div>
      <h3>Recent people</h3>
      {["Rahul Sharma", "Priya Singh", "Aman Verma"].map((s, i) => (
        <div key={s} className="line entry">
          <b>{s}</b>
          <strong className={i === 2 ? "negative" : "positive"}>
            {hide
              ? "••••"
              : [paid ? "Settled" : "+₹1,500", "+₹7,000", "−₹4,000"][i]}
          </strong>
        </div>
      ))}
      <button className="lime" onClick={() => pay(!paid)}>
        {paid ? <Check /> : <Plus />}
        {paid ? "Undo settlement" : "Settle Rahul’s balance"}
      </button>
    </div>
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
    "Start locally as a guest. Export a backup before clearing your browser.",
  ],
] as const;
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
            <a className="btn outline" href="/demo">
              <Play fill="currentColor" size={16} /> Try live demo
            </a>
          </div>
          <div className="points">
            <span>
              <Check /> Free to use
            </span>
            <span>
              <Check /> Works offline
            </span>
            <span>
              <Check /> No account needed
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
      <section id="how" className="wrap split block">
        <Preview />
        <div>
          <div className="caption">How it works</div>
          <h2>From “I’ll pay you back” to “hisab barabar.”</h2>
          <p>
            Add a person, record what changed hands, then settle in full or in
            parts. Try settling Rahul’s sample balance here.
          </p>
          <a href="/demo" className="btn black">
            Explore demo <ArrowRight />
          </a>
        </div>
      </section>
      <section className="wrap block" id="offline">
        <WifiOff />
        <h2>No signal? No problem.</h2>
        <p>
          Open once online and let the app finish caching. Your ledger lives in
          this browser, so you can add entries even in airplane mode. Back up
          regularly to protect against device loss.
        </p>
        <Install />
      </section>
      <section className="wrap block" id="faq">
        <h2>FAQs</h2>
        {[
          [
            "Can I start for free?",
            "Yes. Choose guest mode to start on this device.",
          ],
          [
            "Can I send money?",
            "You can share UPI requests. Verify payment yourself before recording a repayment.",
          ],
          [
            "What happens if I clear browser data?",
            "Guest records and unsynced changes will be lost. Export a backup first.",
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
        "Service unavailable or access denied",
    );
  return r.json();
}
const pages: Record<string, string> = {
  about:
    "kitna-re is a personal ledger for loans, repayments and shared expenses.",
  contact:
    "Send feedback through Help in your account or report technical issues on GitHub. Never post financial or personal data publicly.",
  privacy:
    "Guest data stays in this browser. Signed-in data syncs to the configured database. Shared proposals disclose only what you submit. Browser storage is not encrypted by this app. Use a trusted device. Voice input may use your browser’s remote services.",
  terms:
    "Verify your records and payments independently. This app records balances and does not move money. Keep secure backups. Use only contact information you have permission to store.",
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
  return (
    <div className="center">
      <Brand />
      <div className="panel stack">
        <h2>{title[page] || page}</h2>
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
            {page === "register" && (
              <>
                <a className="btn lime" href="/welcome">
                  Continue as guest <ArrowRight />
                </a>
                <small>
                  Stored on this device. Clearing browser data deletes guest
                  records.
                </small>
              </>
            )}
            {enabled ? (
              <form
                className="stack"
                onSubmit={async (e) => {
                  e.preventDefault();
                  set(true);
                  const fields = Object.fromEntries(
                    new FormData(e.currentTarget),
                  );
                  try {
                    if (page === "login") {
                      const r = await signIn("credentials", {
                        ...fields,
                        redirect: false,
                      });
                      if (r?.error)
                        throw Error(
                          "Check your credentials and verify your email. Too many attempts may temporarily block login.",
                        );
                      location.assign("/dashboard");
                      return;
                    }
                    const [email, token] = location.hash.slice(1).split("|");
                    const result = await request("account", {
                      action: page,
                      email: decodeURIComponent(email),
                      token,
                      ...fields,
                    });
                    alert(result.message);
                    location.assign("/login");
                  } catch (e) {
                    toast.error(String(e));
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
                      minLength={10}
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
                    Continue with Google
                  </button>
                )}
                {page === "login" && (
                  <a href="/forgot-password">Forgot password?</a>
                )}
              </form>
            ) : (
              <p>
                Cloud accounts are unavailable here. You can use the local
                ledger.
              </p>
            )}
            <a href={page === "login" ? "/register" : "/login"}>
              {page === "login"
                ? "Get started as guest or register →"
                : "Already registered? Log in →"}
            </a>
          </>
        )}
      </div>
    </div>
  );
}
