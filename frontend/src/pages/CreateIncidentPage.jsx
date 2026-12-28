import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, ArrowRight, CheckCircle2, Loader2, Send } from "lucide-react";
import { createIncident, extractApiError } from "../services/api";

const INITIAL_FORM = {
  service: "",
  error_type: "",
  error_message: "",
  stack_trace: "",
  severity: "medium",
  environment: "production",
  repository: "",
  timestamp: "",
};

export default function CreateIncidentPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState(INITIAL_FORM);
  const [validationError, setValidationError] = useState(null);
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdResult, setCreatedResult] = useState(null);

  const handleChange = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
    setValidationError(null);
    setSubmitError(null);
  };

  const validate = () => {
    if (!form.service.trim()) return "Service name is required.";
    if (!form.error_type.trim()) return "Error type is required.";
    if (!form.error_message.trim()) return "Error message is required.";
    if (form.repository.trim()) {
      const repo = form.repository.trim();
      const validGithubUrl = /^https?:\/\/github\.com\/[^/]+\/[^/]+/i.test(repo);
      const validOwnerRepo = /^[^/\s]+\/[^/\s]+$/.test(repo);
      if (!validGithubUrl && !validOwnerRepo) {
        return "Repository must be 'owner/repo' or 'https://github.com/owner/repo'.";
      }
    }
    return null;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errMsg = validate();
    if (errMsg) {
      setValidationError(errMsg);
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    setCreatedResult(null);

    try {
      const payload = {
        service: form.service.trim(),
        error_type: form.error_type.trim(),
        error_message: form.error_message.trim(),
        stack_trace: form.stack_trace.trim() || null,
        severity: form.severity,
        environment: form.environment.trim() || "production",
        repository: form.repository.trim() || null,
      };
      if (form.timestamp) {
        payload.timestamp = new Date(form.timestamp).toISOString();
      }

      const result = await createIncident(payload);
      setCreatedResult(result);
      setForm(INITIAL_FORM);
    } catch (err) {
      setSubmitError(extractApiError(err, "Failed to submit incident"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Report New Incident
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Submits an incident payload to{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">
            POST /webhook/incidents
          </code>
          .
        </p>
      </div>

      {createdResult ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="flex-1">
              <h3 className="text-sm font-medium text-emerald-900 dark:text-emerald-200">
                {createdResult.message || "Incident created"}
              </h3>
              <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-300">
                Incident ID:{" "}
                <span className="font-mono font-semibold">{createdResult.incident_id}</span>
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/incidents/${createdResult.incident_id}`)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  Open Investigation
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <Link
                  to="/incidents"
                  className="rounded-md border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-200"
                >
                  View All Incidents
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {validationError || submitError ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50/70 p-4 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{validationError || submitError}</span>
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="service"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Service <span className="text-red-500">*</span>
            </label>
            <input
              id="service"
              type="text"
              required
              value={form.service}
              onChange={handleChange("service")}
              placeholder="e.g. payment-service"
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="error_type"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Error Type <span className="text-red-500">*</span>
            </label>
            <input
              id="error_type"
              type="text"
              required
              value={form.error_type}
              onChange={handleChange("error_type")}
              placeholder="e.g. DatabaseConnectionError"
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="error_message"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Error Message <span className="text-red-500">*</span>
          </label>
          <textarea
            id="error_message"
            required
            rows={2}
            value={form.error_message}
            onChange={handleChange("error_message")}
            placeholder="e.g. Connection timeout while connecting to PostgreSQL"
            className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div>
          <label
            htmlFor="stack_trace"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Stack Trace <span className="text-slate-400">(optional)</span>
          </label>
          <textarea
            id="stack_trace"
            rows={4}
            value={form.stack_trace}
            onChange={handleChange("stack_trace")}
            placeholder="Paste traceback or log excerpt..."
            className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="severity"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Severity
            </label>
            <select
              id="severity"
              value={form.severity}
              onChange={handleChange("severity")}
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="critical">critical</option>
              <option value="high">high</option>
              <option value="medium">medium</option>
              <option value="low">low</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="environment"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Environment
            </label>
            <select
              id="environment"
              value={form.environment}
              onChange={handleChange("environment")}
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="production">production</option>
              <option value="staging">staging</option>
              <option value="development">development</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="timestamp"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Timestamp <span className="text-slate-400">(optional)</span>
            </label>
            <input
              id="timestamp"
              type="datetime-local"
              value={form.timestamp}
              onChange={handleChange("timestamp")}
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="repository"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            GitHub Repository <span className="text-slate-400">(optional)</span>
          </label>
          <input
            id="repository"
            type="text"
            value={form.repository}
            onChange={handleChange("repository")}
            placeholder="owner/repository or https://github.com/owner/repository"
            className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Used by the investigation agent to fetch recent public commits.
          </p>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <Link
            to="/incidents"
            className="rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Submitting...
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                Submit Incident
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
