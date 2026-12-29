import { useState, useEffect } from "react";
import { confirmAccountDeletion } from "./api";
import PageStyle from "./components/PageStyle";

export default function ConfirmDelete() {
  const [status, setStatus] = useState("confirming"); // confirming | success | error
  const [message, setMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");

    if (!token) {
      setStatus("error");
      setMessage("No deletion token found in this link.");
      return;
    }

    confirmAccountDeletion(token)
      .then((data) => {
        setStatus("success");
        setMessage(data.message);
      })
      .catch((err) => {
        setStatus("error");
        setMessage(err.message);
      });
  }, []);

  return (
    <div className="cd-root">
      <div className="cd-card">
        <div className="cd-logo">IA</div>

        {status === "confirming" && (
          <>
            <div className="cd-title">Deleting your account…</div>
            <div className="cd-desc">Please wait a moment.</div>
          </>
        )}

        {status === "success" && (
          <>
            <div className="cd-icon success">✓</div>
            <div className="cd-title">Account deleted</div>
            <div className="cd-desc">{message}</div>
          </>
        )}

        {status === "error" && (
          <>
            <div className="cd-icon error">✕</div>
            <div className="cd-title">Something went wrong</div>
            <div className="cd-desc">{message}</div>
          </>
        )}
      </div>

      <PageStyle css={`
        * { margin: 0; padding: 0; box-sizing: border-box; }

        .cd-root {
          background: var(--ground); min-height: 100vh; display: flex;
          align-items: center; justify-content: center;
          font-family: var(--font-ui); color: var(--text);
        }

        .cd-card {
          width: 360px; max-width: 90vw; text-align: center;
          background: rgb(var(--card-rgb) / 0.9); border: 1px solid rgb(var(--accent-rgb) / 0.2);
          border-radius: 20px; padding: 40px 32px;
          box-shadow: 0 0 60px rgb(var(--accent-rgb) / 0.12);
        }

        .cd-logo {
          width: 48px; height: 48px; border-radius: 50%; margin: 0 auto 20px;
          background: radial-gradient(circle at 30% 30%, var(--accent), var(--accent-deep) 70%);
          display: flex; align-items: center; justify-content: center;
          font-family: var(--font-display); font-weight: 700; font-size: 17px;
          color: var(--on-accent);
        }

        .cd-icon {
          width: 44px; height: 44px; border-radius: 50%; margin: 0 auto 16px;
          display: flex; align-items: center; justify-content: center; font-size: 20px;
        }

        .cd-icon.success { background: rgb(var(--good-rgb) / 0.15); color: var(--good); }
        .cd-icon.error { background: rgb(var(--accent-rgb) / 0.15); color: var(--accent-soft); }

        .cd-title {
          font-family: var(--font-display); font-weight: 600;
          font-size: 17px; margin-bottom: 8px; color: var(--text-strong);
        }

        .cd-desc { font-size: 13px; color: var(--text-muted); line-height: 1.6; }
      `} />
    </div>
  );
}