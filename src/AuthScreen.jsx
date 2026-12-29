import { useState } from "react";
import { useAuth } from "./AuthContext";
import PageStyle from "./components/PageStyle";
import SmokeBackground from "./components/SmokeBackground";
import { press } from "./press";

// Turns Supabase's raw error text into something a person can act on.
function friendlyAuthError(raw) {
  const text = String(raw || "");
  if (/email not confirmed/i.test(text)) {
    return {
      message: "Your email isn't confirmed yet. Open the confirmation link we emailed you (check your spam folder), or resend it below.",
      needsConfirm: true,
    };
  }
  if (/invalid login credentials/i.test(text)) {
    return { message: "Wrong email or password.", needsConfirm: false };
  }
  if (/rate limit/i.test(text)) {
    return {
      message: "Too many emails were sent recently. Please wait a while and try again, or continue with Google.",
      needsConfirm: false,
    };
  }
  if (/already registered|already exists/i.test(text)) {
    return { message: "An account with this email already exists. Try logging in instead.", needsConfirm: false };
  }
  return { message: text || "Something went wrong. Please try again.", needsConfirm: false };
}

export default function AuthScreen() {
  const { signInWithEmail, signUpWithEmail, signInWithGoogle, resendConfirmation } = useAuth();
  const [mode, setMode] = useState("login"); // "login" | "signup"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [needsConfirm, setNeedsConfirm] = useState(false);

  async function handleResend() {
    setError("");
    setMessage("");
    try {
      await resendConfirmation(email);
      setNeedsConfirm(false);
      setMessage("Confirmation email sent — check your inbox and your spam folder.");
    } catch (err) {
      const friendly = friendlyAuthError(err.message);
      setError(friendly.message);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    setNeedsConfirm(false);
    setLoading(true);

    try {
      if (mode === "signup") {
        const data = await signUpWithEmail(email, password);
        // If email confirmation is switched off in Supabase, signing up logs the
        // person straight in and there is nothing to confirm.
        if (!data?.session) {
          setMessage("Account created! Check your email (and spam folder) for a confirmation link, then log in.");
          setMode("login");
        }
      } else {
        await signInWithEmail(email, password);
      }
    } catch (err) {
      const friendly = friendlyAuthError(err.message);
      setError(friendly.message);
      setNeedsConfirm(friendly.needsConfirm);
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setError("");
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="auth-root">
      {/* The same smoke, wall and grain as the app, at the strength set in Appearance on this device. */}
      <SmokeBackground />

      <div className="auth-card">
        <div className="auth-logo">
          <div className="auth-logo-orb">IA</div>
          <div className="auth-brand-mark">
            Isahiri<span>AI</span>
          </div>
        </div>

        <div className="auth-tabs">
          <div
            className={`auth-tab ${mode === "login" ? "active" : ""}`}
            {...press(() => { setMode("login"); setError(""); setMessage(""); })}
          >
            Log in
          </div>
          <div
            className={`auth-tab ${mode === "signup" ? "active" : ""}`}
            {...press(() => { setMode("signup"); setError(""); setMessage(""); })}
          >
            Sign up
          </div>
        </div>

        <div className="google-btn" {...press(handleGoogle)}>
          <span className="google-icon">G</span>
          Continue with Google
        </div>

        <div className="auth-divider"><span>or</span></div>

        <form onSubmit={handleSubmit} className="auth-form">
          <input
            className="auth-input"
            type="email"
            placeholder="Email"
            aria-label="Email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            className="auth-input"
            type="password"
            placeholder={mode === "signup" ? "Password (at least 10 characters)" : "Password"}
            aria-label="Password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={mode === "signup" ? 10 : undefined} // SEC-2: older, shorter passwords still log in
            required
          />

          {error && <div className="auth-error" role="alert">{error}</div>}
          {needsConfirm && email && (
            <div className="auth-resend" {...press(handleResend)}>Resend confirmation email</div>
          )}
          {message && <div className="auth-message" role="status">{message}</div>}

          <button className="auth-submit" type="submit" disabled={loading}>
            {loading ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}
          </button>
        </form>

        <div className="auth-footer">
          {mode === "login" ? (
            <>Don't have an account? <span {...press(() => setMode("signup"))}>Sign up</span></>
          ) : (
            <>Already have an account? <span {...press(() => setMode("login"))}>Log in</span></>
          )}
        </div>
      </div>

      <PageStyle css={`
        * { margin: 0; padding: 0; box-sizing: border-box; }

        .auth-root {
          background: var(--ground);
          font-family: var(--font-ui);
          color: var(--text);
          min-height: 100vh; min-height: 100dvh;
          padding: 24px 0;
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          overflow: hidden;
        }

        .auth-card {
          position: relative; z-index: 2; width: 380px; max-width: 90vw;
          background: var(--panel); border: 1px solid rgb(var(--accent-rgb) / 0.34);
          border-radius: 20px; padding: 36px 32px;
          box-shadow: 0 0 60px rgb(var(--accent-rgb) / 0.12), 0 20px 60px rgb(var(--shade-rgb) / 0.6);
        }

        .auth-logo { display: flex; flex-direction: column; align-items: center; gap: 12px; margin-bottom: 28px; }

        .auth-logo-orb {
          width: 52px; height: 52px; border-radius: 50%;
          background: radial-gradient(circle at 30% 30%, var(--accent), var(--accent-deep) 70%);
          display: flex; align-items: center; justify-content: center;
          font-family: var(--font-display); font-weight: 700; font-size: 19px;
          color: var(--on-accent); box-shadow: 0 0 28px rgb(var(--accent-rgb) / 0.5);
        }

        .auth-brand-mark { font-family: var(--font-display); font-weight: 700; font-size: 20px; letter-spacing: -0.02em; color: var(--text-strong); }
        .auth-brand-mark span { color: var(--accent); text-shadow: 0 0 20px rgb(var(--accent-rgb) / 0.6); }

        .auth-tabs {
          display: flex; background: rgb(var(--tint-rgb) / 0.03);
          border: 1px solid rgb(var(--accent-rgb) / 0.15); border-radius: 12px;
          padding: 4px; margin-bottom: 20px;
        }

        .auth-tab { flex: 1; text-align: center; padding: 9px; border-radius: 8px; font-size: 13px; font-weight: 500; color: var(--text-muted); cursor: pointer; transition: all 0.2s; }
        .auth-tab.active { background: linear-gradient(135deg, rgb(var(--accent-rgb) / 0.18), rgb(var(--deep-rgb) / 0.25)); color: var(--accent-ink); box-shadow: inset 0 0 0 1px rgb(var(--accent-rgb) / 0.3); }

        .google-btn {
          display: flex; align-items: center; justify-content: center; gap: 10px;
          padding: 12px; border-radius: 12px; background: rgb(var(--tint-rgb) / 0.04);
          border: 1px solid rgb(var(--accent-rgb) / 0.2); color: var(--text); font-size: 13.5px;
          font-weight: 500; cursor: pointer; transition: all 0.2s; margin-bottom: 18px;
        }

        .google-btn:hover { background: rgb(var(--accent-rgb) / 0.08); border-color: rgb(var(--accent-rgb) / 0.35); }

        .google-icon {
          width: 20px; height: 20px; border-radius: 50%; background: var(--white); color: #333;
          display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700;
        }

        .auth-divider { display: flex; align-items: center; gap: 12px; margin-bottom: 18px; font-size: 11px; color: var(--text-muted); }
        .auth-divider::before, .auth-divider::after { content: ''; flex: 1; height: 1px; background: rgb(var(--accent-rgb) / 0.15); }

        .auth-form { display: flex; flex-direction: column; gap: 12px; }

        .auth-input {
          background: rgb(var(--tint-rgb) / 0.03); border: 1px solid rgb(var(--accent-rgb) / 0.2);
          border-radius: 12px; padding: 12px 16px; color: var(--text); font-size: 13.5px;
          font-family: inherit; outline: none; transition: border-color 0.2s;
        }

        .auth-input:focus { border-color: rgb(var(--accent-rgb) / 0.5); }
        .auth-input::placeholder { color: var(--text-muted); }

        .auth-error { background: rgb(var(--accent-rgb) / 0.1); border: 1px solid rgb(var(--accent-rgb) / 0.3); color: var(--accent-ink); font-size: 12px; padding: 10px 14px; border-radius: 8px; }
        .auth-message { background: rgb(var(--good-rgb) / 0.08); border: 1px solid rgb(var(--good-rgb) / 0.3); color: var(--good); font-size: 12px; padding: 10px 14px; border-radius: 8px; }

        .auth-submit {
          background: var(--accent); border: none;
          border-radius: 12px; padding: 12px; color: var(--on-accent); font-size: 13.5px;
          font-weight: 600; cursor: pointer; font-family: inherit;
          box-shadow: 0 0 20px rgb(var(--accent-rgb) / 0.3); transition: all 0.2s;
        }

        .auth-submit:disabled { opacity: 0.5; cursor: not-allowed; }
        .auth-submit:not(:disabled):hover { box-shadow: 0 0 28px rgb(var(--accent-rgb) / 0.45); }

        .auth-resend { text-align: center; font-size: 12.5px; color: var(--accent-soft); cursor: pointer; font-weight: 500; }
        .auth-resend:hover { text-decoration: underline; }

        .auth-footer { text-align: center; margin-top: 20px; font-size: 12px; color: var(--text-muted); }
        .auth-footer span { color: var(--accent-soft); cursor: pointer; font-weight: 500; }
        .auth-footer span:hover { text-decoration: underline; }
      `} />
    </div>
  );
}