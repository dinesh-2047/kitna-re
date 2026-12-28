import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Brand } from "@/components/public";
import { Store } from "@/lib/local";
import { messages } from "@/lib/messages";
const random = () => crypto.getRandomValues(new Uint8Array(32));
async function derive(pin: string, salt: number[]) {
  const input = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return Array.from(
    new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          salt: new Uint8Array(salt),
          iterations: 600000,
          hash: "SHA-256",
        },
        input,
        256,
      ),
    ),
  ).join(".");
}
type Lock = { salt: number[]; proof: string; credential?: number[] };
const key = (store: Store) => "lock." + store.owner;
const read = (store: Store): Lock | null =>
  JSON.parse(localStorage.getItem(key(store)) || "null");
export function LockSettings({ store }: { store: Store }) {
  const [lock, set] = useState(read(store));
  function save(value: Lock | null) {
    localStorage.setItem(key(store), JSON.stringify(value));
    set(value);
  }
  return (
    <section className="stack">
      <h3>App lock</h3>
      <small>
        This device only. A screen lock does not encrypt browser data. Save a
        backup before enabling it.
      </small>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = new FormData(form),
            pin = String(f.get("pin"));
          if (lock) {
            if ((await derive(pin, lock.salt)) !== lock.proof)
              return toast.error(messages.incorrectPin);
            save(null);
          } else {
            if (pin !== f.get("confirm"))
              return toast.error(messages.pinsMismatch);
            const salt = Array.from(random());
            save({ salt, proof: await derive(pin, salt) });
          }
          form.reset();
        }}
      >
        <label>
          {lock ? "Current PIN" : "New PIN · 6–12 digits"}
          <input
            type="password"
            name="pin"
            inputMode="numeric"
            pattern="[0-9]{6,12}"
            autoComplete="off"
            required
          />
        </label>
        {!lock && (
          <label>
            Repeat PIN
            <input
              name="confirm"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              required
            />
          </label>
        )}
        <button>{lock ? "Remove PIN" : "Enable PIN"}</button>
      </form>
      {lock && (
        <>
          <button onClick={() => location.reload()}>Lock now</button>
          {window.PublicKeyCredential && !lock.credential && (
            <button
              onClick={async () => {
                try {
                  const c = (await navigator.credentials.create({
                    publicKey: {
                      challenge: random(),
                      rp: { name: "kitna-re" },
                      user: {
                        id: random(),
                        name: store.owner,
                        displayName: "kitna-re",
                      },
                      pubKeyCredParams: [
                        { type: "public-key", alg: -7 },
                        { type: "public-key", alg: -257 },
                      ],
                      authenticatorSelection: {
                        authenticatorAttachment: "platform",
                        userVerification: "required",
                      },
                    },
                  })) as PublicKeyCredential;
                  save({
                    ...lock,
                    credential: Array.from(new Uint8Array(c.rawId)),
                  });
                  toast.success(messages.deviceUnlockEnabled);
                } catch {
                  toast.error(messages.deviceUnlockUnavailable);
                }
              }}
            >
              Enable device unlock
            </button>
          )}
        </>
      )}
    </section>
  );
}
export function Lock({
  store,
  children,
}: {
  store: Store;
  children: React.ReactNode;
}) {
  const [locked, set] = useState(read(store)),
    [failed, fail] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function check() {
      clearTimeout(timer);
      if (document.hidden) timer = setTimeout(() => set(read(store)), 60000);
    }
    const switchUser = (e: StorageEvent) => {
      if (e.key === "owner" && store.cloud && e.newValue !== store.owner)
        location.replace("/login");
    };
    window.addEventListener("storage", switchUser);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("storage", switchUser);
    };
  }, [store]);
  if (!locked) return children;
  return (
    <div className="center">
      <Brand />
      <form
        className="panel stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const pin = String(new FormData(e.currentTarget).get("pin"));
          await new Promise((resolve) =>
            setTimeout(resolve, Math.min(10000, failed * 500)),
          );
          if ((await derive(pin, locked.salt)) === locked.proof) set(null);
          else {
            fail(failed + 1);
            toast.error(messages.incorrectPin);
          }
        }}
      >
        <label>
          Enter PIN
          <input type="password" name="pin" inputMode="numeric" required />
        </label>
        <button className="lime">Unlock</button>
        {locked.credential && (
          <button
            type="button"
            onClick={async () => {
              try {
                const c = (await navigator.credentials.get({
                  publicKey: {
                    challenge: random(),
                    allowCredentials: [
                      {
                        type: "public-key",
                        id: new Uint8Array(locked.credential!),
                      },
                    ],
                    userVerification: "required",
                  },
                })) as PublicKeyCredential;
                if (
                  c &&
                  Array.from(new Uint8Array(c.rawId)).join(".") ===
                    locked.credential!.join(".")
                )
                  set(null);
              } catch {
                toast.error(messages.pinFallback);
              }
            }}
          >
            Use device unlock
          </button>
        )}
      </form>
    </div>
  );
}
