import { useState } from 'react';
import { ShieldCheck, Lock, AlertCircle, Building2 } from 'lucide-react';

interface LoginScreenProps {
  onSignIn: (domainHint?: string) => Promise<void>;
  isLoading: boolean;
  authError: string | null;
  schoolName?: string;
  configuredDomain?: string;
  strictEnforcement?: boolean;
}

export function LoginScreen({
  onSignIn,
  isLoading,
  authError,
  schoolName = 'International American School of Cancún',
  configuredDomain = '',
  strictEnforcement = false,
}: LoginScreenProps) {
  const [domainHint, setDomainHint] = useState(configuredDomain);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSignIn(domainHint.trim() || undefined);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between px-6 py-8">
      <header className="max-w-5xl w-full mx-auto bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex items-center justify-between gap-6">
        <div className="flex items-center gap-3.5 min-w-0">
          <img
            src="/assets/aistudio/IAS_Logo_transparent_BG_fbd2c2a1.png"
            alt="International American School of Cancún logo"
            className="h-11 w-auto object-contain shrink-0"
          />
          <div className="min-w-0">
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-[#172D5C] block truncate">
              {schoolName}
            </span>
            <span className="text-xs text-slate-500 block">
              Hall Pass & Live Campus Operations
            </span>
          </div>
        </div>
        <span className="hidden sm:inline-block text-xs font-medium text-[#172D5C] whitespace-nowrap shrink-0">
          Faculty & Administration Portal
        </span>
      </header>

      <main className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center my-auto py-10">
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#BF2D32]" />
              <p className="text-xs font-semibold tracking-wide text-[#172D5C]">
                Google Workspace Single Sign-On
              </p>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#172D5C] leading-tight [text-wrap:balance]">
              Real-time hall pass operations for every classroom and corridor.
            </h1>
            <p className="text-base text-slate-600 max-w-xl leading-relaxed">
              Issue digital passes in one tap, monitor active student locations across campus wings simultaneously, manage room waitlists, and receive automated overtime alerts during school hours.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="bg-white border border-slate-200 border-t-2 border-t-[#89C6DF] rounded-lg p-4 space-y-1">
              <p className="text-xs font-medium text-[#172D5C]/70">Synchronized</p>
              <p className="text-sm font-semibold text-[#172D5C]">Live Campus Map</p>
              <p className="text-xs text-slate-600">Shared visibility across all faculty screens</p>
            </div>
            <div className="bg-white border border-slate-200 border-t-2 border-t-[#BF2D32] rounded-lg p-4 space-y-1">
              <p className="text-xs font-medium text-[#BF2D32]">Automated</p>
              <p className="text-sm font-semibold text-[#172D5C]">Overtime Escalation</p>
              <p className="text-xs text-slate-600">Audio chime, alert banner, and admin queue</p>
            </div>
            <div className="bg-white border border-slate-200 border-t-2 border-t-[#172D5C] rounded-lg p-4 space-y-1">
              <p className="text-xs font-medium text-[#172D5C]/70">Role-Gated</p>
              <p className="text-sm font-semibold text-[#172D5C]">Admin & Teacher RBAC</p>
              <p className="text-xs text-slate-600">Verified Workspace domain enforcement</p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[#172D5C]">
                <ShieldCheck className="w-5 h-5 text-[#172D5C] shrink-0" />
                <h2 className="font-display text-lg font-semibold">
                  Sign in with Google Workspace
                </h2>
              </div>
              <p className="text-sm text-slate-600">
                Authenticate using your institutional Google account to access classroom passes and live campus tracking.
              </p>
            </div>

            <div className="bg-[#89C6DF]/15 border border-[#89C6DF]/60 rounded-lg p-3.5 flex items-start gap-3">
              <Lock className="w-4 h-4 text-[#172D5C] mt-0.5 shrink-0" />
              <div className="text-xs text-[#172D5C]/85 space-y-0.5">
                <p className="font-semibold text-[#172D5C]">
                  {strictEnforcement && configuredDomain
                    ? `Restricted to @${configuredDomain}`
                    : configuredDomain
                      ? `Domain hint @${configuredDomain} · Open Test Fallback active`
                      : 'Open Test Fallback active · Any verified Google account'}
                </p>
                <p>
                  Administrators can configure strict domain restrictions in School Settings after sign-in.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="workspace-domain-hint"
                  className="flex items-center gap-1.5 text-xs font-medium text-[#172D5C]"
                >
                  <Building2 className="w-3.5 h-3.5 text-[#172D5C]/60" />
                  Workspace Domain Hint (Optional)
                </label>
                <input
                  id="workspace-domain-hint"
                  type="text"
                  value={domainHint}
                  onChange={(e) => setDomainHint(e.target.value)}
                  placeholder="e.g. iascancun.edu.mx"
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-[#172D5C] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#172D5C]/20 focus:border-[#172D5C]"
                />
              </div>

              {authError && (
                <div
                  role="alert"
                  className="bg-[#BF2D32]/10 border border-[#BF2D32]/30 rounded-lg p-3 flex items-start gap-2.5 text-xs text-[#BF2D32]"
                >
                  <AlertCircle className="w-4 h-4 text-[#BF2D32] shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                  </div>
                  <span>{isLoading ? 'Verifying Workspace Account...' : 'Sign in with Google'}</span>
                </div>
              </button>
            </form>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 border-t border-slate-200 pt-4">
        <span>International American School of Cancún · Hall Pass Operations</span>
        <span>Role-based access for verified faculty & administrators</span>
      </footer>
    </div>
  );
}
