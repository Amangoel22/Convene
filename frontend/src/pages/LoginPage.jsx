import { PasswordField } from "@/components/ui/PasswordField";
import { validPassword, passwordHint } from "@/lib/identity";
import { apiFetch } from "@/lib/api";
// Purpose: LoginPage implements this source module.
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAppStore } from "@/store/useAppStore";
import { GlassButton } from "@/components/glass/GlassButton";
import { ConveneMark } from "@/components/brand/ConveneMark";
import { getApiBase } from "@/lib/api";
import {
  LogIn,
  UserPlus,
  Sparkles,
  AlertCircle,
  ShieldCheck,
} from "lucide-react";
import "@/styles/login.css";

// Renders the authentication form and initializes the authenticated session.
export function LoginPage() {
  const navigate = useNavigate();
  const setUserSession = useAppStore((state) => state.setUserSession);

  const [isRegister, setIsRegister] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(() =>
    new URLSearchParams(window.location.search).has("expired")
      ? "Your session ended. Sign in again."
      : "",
  );

  // Login form state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Register form state
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regInviteKey, setRegInviteKey] = useState("");

  const API_BASE = getApiBase();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    // Read the submitted fields even when a password manager fills them silently.
    const fields = new FormData(e.currentTarget);
    const email = fields.get("email").trim();
    const password = fields.get("password");
    if (isRegister && !validPassword(password)) {
      setError(passwordHint);
      return;
    }
    setLoading(true);

    const endpoint = isRegister
      ? `${API_BASE}/auth/register`
      : `${API_BASE}/auth/login`;
    const payload = isRegister
      ? {
          name: fields.get("name"),
          email,
          password,
          phone: fields.get("phone").replace(/\D/g, ""),
          inviteKey: fields.get("inviteKey"),
        }
      : { email, password };

    try {
      const res = await apiFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      // Parse the response defensively so a misconfigured deployment reports the API problem clearly.
      const responseText = await res.text();
      let data;
      try {
        data = JSON.parse(responseText);
      } catch {
        if (
          responseText.trimStart().startsWith("<!DOCTYPE") ||
          responseText.trimStart().startsWith("<html")
        ) {
          throw new Error(
            "The frontend is not connected to the backend API. Set VITE_API_URL to the deployed backend URL and rebuild the frontend.",
          );
        }
        throw new Error(
          "The server returned an invalid authentication response.",
        );
      }

      if (!res.ok) {
        throw new Error(data.error || "Authentication failed.");
      }

      setUserSession(data.user);

      // ProtectedRoute loads the user's organizing events once after login.
      navigate(
        data.pendingInvite
          ? "/onboarding?join=1"
          : isRegister
            ? "/onboarding"
            : "/dashboard",
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-layout min-h-screen w-full bg-token-page">
      <section className="login-story" aria-label="About Convene">
        <a className="login-story-brand" href="/" aria-label="Convene home">
          <span>
            <ConveneMark size={20} />
          </span>{" "}
          convene
        </a>
        <div className="login-story-copy">
          <p className="login-story-eyebrow">EVENTS, IN SYNC</p>
          <h1>
            Every moving part.
            <br />
            <span>One clear picture.</span>
          </h1>
          <p>
            Bring schedules, teams, tasks, and event-day decisions together—so
            everyone knows what happens next.
          </p>
          <div className="login-story-preview" aria-hidden="true">
            <div className="login-preview-heading">
              <span className="login-preview-mark">
                <Sparkles size={14} />
              </span>
              <span>
                <b>Event flow</b>
                <small>Live run of show</small>
              </span>
              <i>IN SYNC</i>
            </div>
            <div className="login-preview-track">
              <span className="is-done">✓</span>
              <i />
              <span className="is-current">
                <b />
              </span>
              <i />
              <span />
              <i />
              <span />
            </div>
            <div className="login-preview-labels">
              <span>Check-in</span>
              <span>Opening</span>
              <span>Sessions</span>
              <span>Finale</span>
            </div>
            <div className="login-preview-update">
              <span>✓</span>
              <b>Team task completed</b>
              <small>Just now</small>
            </div>
          </div>
        </div>
        <p className="login-story-foot">
          One workspace for the people behind a great event.
        </p>
      </section>
      <section className="login-form-side" aria-label="Sign in or register">
        <div className="login-form-card w-full max-w-md surface-card-token border border-token rounded-3xl p-8 shadow-xl">
          {/* Header */}
          <div className="text-center space-y-2 mb-6">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl accent-surface-token text-token-accent mb-2">
              <Sparkles size={24} />
            </div>
            <h1 className="type-2xl weight-bold text-token-primary">
              Welcome to Convene
            </h1>
            <p className="type-xs text-token-secondary weight-medium">
              Event operations & command portal authentication
            </p>
          </div>

          {/* Tab Switcher */}
          <div className="flex field-token p-1 rounded-full mb-6">
            <button
              type="button"
              onClick={() => {
                setIsRegister(false);
                setError("");
              }}
              className={`flex-1 py-1.5 type-xs weight-bold rounded-full transition-colors ${
                !isRegister
                  ? "surface-card-token text-token-primary shadow-sm"
                  : "text-token-secondary hover:text-token-primary"
              }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => {
                setIsRegister(true);
                setError("");
              }}
              className={`flex-1 py-1.5 type-xs weight-bold rounded-full transition-colors ${
                isRegister
                  ? "surface-card-token text-token-primary shadow-sm"
                  : "text-token-secondary hover:text-token-primary"
              }`}
            >
              Register
            </button>
          </div>

          {/* Error Alert */}
          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-2xl bg-token-error/10 p-3 type-xs weight-semibold text-token-error border border-token-error/20">
              <AlertCircle size={16} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Auth Form */}
          <form
            key={isRegister ? "register" : "login"}
            id={isRegister ? "register" : "login"}
            method="post"
            autoComplete="on"
            onSubmit={handleSubmit}
            className="space-y-4"
          >
            {isRegister ? (
              <>
                <div>
                  <label
                    htmlFor="register-name"
                    className="type-xs weight-bold text-token-muted uppercase tracking-wider block mb-1"
                  >
                    Full Name
                  </label>
                  <input
                    id="register-name"
                    name="name"
                    autoComplete="name"
                    type="text"
                    required
                    placeholder="Name"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    className="h-10 w-full rounded-full field-token border border-token px-4 type-xs weight-semibold text-token-primary outline-none placeholder:text-token-muted"
                  />
                </div>

                <div className="relative group">
                  <label
                    htmlFor="register-email"
                    className="type-xs weight-bold text-token-muted uppercase tracking-wider block mb-1"
                  >
                    Email Address
                  </label>
                  <input
                    id="register-email"
                    name="email"
                    autoComplete="username"
                    type="email"
                    required
                    placeholder="name@gmail.com"
                    aria-label="Email address"
                    aria-describedby="email-hint"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className="h-10 w-full rounded-full field-token border border-token px-4 type-xs weight-semibold text-token-primary outline-none placeholder:text-token-muted"
                  />
                  <span
                    id="email-hint"
                    role="tooltip"
                    className="absolute left-0 top-full z-10 hidden group-focus-within:block rounded-xl surface-card-token border border-token p-3 shadow-lg type-xs text-token-primary"
                  >
                    Make sure there are no spaces before or after your email
                    address.
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="register-password"
                    className="type-xs weight-bold text-token-muted uppercase tracking-wider block mb-1"
                  >
                    Password
                  </label>
                  <PasswordField
                    id="register-password"
                    name="password"
                    label="Password"
                    key="register"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    placeholder="At least 8 characters"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    className="h-10 w-full rounded-full field-token border border-token px-4 type-xs weight-semibold text-token-primary outline-none placeholder:text-token-muted"
                  />
                  <p className="mt-1 type-xs text-token-secondary">
                    {passwordHint}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="register-phone"
                    className="type-xs weight-bold text-token-muted uppercase tracking-wider block mb-1"
                  >
                    Phone Number
                  </label>
                  <input
                    id="register-phone"
                    name="phone"
                    autoComplete="tel-national"
                    type="tel"
                    required
                    maxLength={10}
                    minLength={10}
                    placeholder="9876543210"
                    value={regPhone}
                    onChange={(e) =>
                      setRegPhone(
                        e.target.value.replace(/\D/g, "").slice(0, 10),
                      )
                    }
                    className="h-10 w-full rounded-full field-token border border-token px-4 type-xs weight-semibold text-token-primary outline-none placeholder:text-token-muted"
                  />
                </div>

                <div>
                  <label
                    htmlFor="register-invite"
                    className="type-xs weight-bold text-token-muted uppercase tracking-wider block mb-1"
                  >
                    Event Invite Key{" "}
                    <span className="normal-case weight-medium">
                      (optional, requires lead approval)
                    </span>
                  </label>
                  <input
                    id="register-invite"
                    name="inviteKey"
                    autoComplete="off"
                    type="text"
                    maxLength={10}
                    value={regInviteKey}
                    onChange={(e) =>
                      setRegInviteKey(
                        e.target.value
                          .replace(/[^a-z0-9]/gi, "")
                          .slice(0, 10)
                          .toUpperCase(),
                      )
                    }
                    placeholder="10-character key"
                    className="h-10 w-full rounded-full field-token border border-token px-4 type-xs weight-semibold uppercase tracking-wider text-token-primary outline-none placeholder:normal-case placeholder:tracking-normal placeholder:text-token-muted"
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="login-email"
                    className="type-xs weight-bold text-token-muted uppercase tracking-wider block mb-1"
                  >
                    Email Address
                  </label>
                  <input
                    id="login-email"
                    name="email"
                    autoComplete="username"
                    type="email"
                    required
                    placeholder="user@example.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    className="h-10 w-full rounded-full field-token border border-token px-4 type-xs weight-semibold text-token-primary outline-none placeholder:text-token-muted"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="type-xs weight-bold text-token-muted uppercase tracking-wider block mb-1"
                  >
                    Password
                  </label>
                  <PasswordField
                    id="login-password"
                    name="password"
                    label="Password"
                    key="login"
                    autoComplete="current-password"
                    required
                    placeholder="••••••••"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="h-10 w-full rounded-full field-token border border-token px-4 type-xs weight-semibold text-token-primary outline-none placeholder:text-token-muted"
                  />
                </div>
              </>
            )}

            <div className="pt-2">
              <GlassButton
                type="submit"
                variant="primary"
                disabled={loading}
                icon={isRegister ? <UserPlus size={16} /> : <LogIn size={16} />}
                className="w-full h-11 type-xs weight-bold rounded-full justify-center"
              >
                {loading
                  ? "Authenticating..."
                  : isRegister
                    ? "Create Account"
                    : "Sign In"}
              </GlassButton>
            </div>
          </form>

          {/* Demo Credentials Footer */}
          <div className="mt-6 pt-4 border-t border-subtle-token text-center type-11 text-token-muted">
            <p className="flex items-center justify-center gap-1 weight-medium">
              Let’s begin
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
