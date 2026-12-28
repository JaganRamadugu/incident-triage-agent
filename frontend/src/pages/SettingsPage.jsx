import { useState } from "react";
import { CheckCircle2, Loader2, RotateCcw, Server, ShieldAlert } from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import {
  extractApiError,
  fetchHealth,
  getApiBaseUrl,
  resetApiBaseUrl,
  setApiBaseUrl,
} from "../services/api";

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [savedNotice, setSavedNotice] = useState(null);

  const handleSaveUrl = (event) => {
    event.preventDefault();
    if (!apiUrl.trim()) return;
    const normalized = setApiBaseUrl(apiUrl);
    setApiUrl(normalized);
    setSavedNotice("Backend API base URL saved to localStorage.");
    setTestResult(null);
  };

  const handleResetUrl = () => {
    const fallback = resetApiBaseUrl();
    setApiUrl(fallback);
    setSavedNotice("Reset to environment default.");
    setTestResult(null);
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetchHealth();
      setTestResult({
        ok: true,
        message: `Connected successfully (${JSON.stringify(res)})`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        message: extractApiError(err, "Connection failed"),
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Settings</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Configure appearance and backend connection preferences.
        </p>
      </div>

      {/* Theme */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Appearance</h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Theme preference is stored locally in your browser.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          {["dark", "light"].map((option) => {
            const active = theme === option;
            return (
              <button
                key={option}
                type="button"
                onClick={() => setTheme(option)}
                className={`rounded-md border px-4 py-2 text-sm font-medium capitalize transition-colors ${
                  active
                    ? "border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/15 dark:text-indigo-300"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                {option} theme
              </button>
            );
          })}
        </div>
      </section>

      {/* API Base URL */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <Server className="h-4 w-4 text-slate-500" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Backend API Configuration
          </h3>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Default from <code className="font-mono">VITE_API_BASE_URL</code>:{" "}
          <code className="font-mono">
            {import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"}
          </code>
        </p>

        <form onSubmit={handleSaveUrl} className="mt-4 space-y-3">
          <input
            type="url"
            value={apiUrl}
            onChange={(e) => {
              setApiUrl(e.target.value);
              setSavedNotice(null);
            }}
            placeholder="http://127.0.0.1:8000"
            className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              className="rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Save URL
            </button>
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Test /health
            </button>
            <button
              type="button"
              onClick={handleResetUrl}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Default
            </button>
          </div>
        </form>

        {savedNotice ? (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {savedNotice}
          </p>
        ) : null}

        {testResult ? (
          <p
            className={`mt-3 text-xs ${
              testResult.ok
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-red-600 dark:text-red-400"
            }`}
          >
            {testResult.message}
          </p>
        ) : null}
      </section>

      {/* App info & unimplemented integrations */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Application Information
        </h3>
        <dl className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Product</dt>
            <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
              IncidentIQ Frontend
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Connected Backend</dt>
            <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
              Autonomous Incident Triage Agent (FastAPI v0.2.0)
            </dd>
          </div>
        </dl>

        <div className="mt-4 flex items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <p>
            Outbound GitHub issue creation, Slack notifications, and server-side persistence of
            investigation payloads are not implemented in the backend yet.
          </p>
        </div>
      </section>
    </div>
  );
}
