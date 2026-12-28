import { GitPullRequest, MessageSquare, ShieldAlert } from "lucide-react";

export default function ApprovalReadinessCard() {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start gap-3">
        <div className="rounded-md bg-indigo-50 p-2 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
          <ShieldAlert className="h-4 w-4" />
        </div>
        <div className="flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Human-in-the-Loop External Actions
            </h3>
            <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Backend endpoints not yet implemented
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Outbound actions require explicit human approval before execution. GitHub issue
            creation and Slack incident notifications are planned integrations and are not yet
            exposed by the FastAPI backend.
          </p>

          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled
              title="GitHub issue creation endpoint is not implemented in the backend yet"
              className="inline-flex cursor-not-allowed items-center gap-2 rounded-md border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-400 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-500"
            >
              <GitPullRequest className="h-3.5 w-3.5" />
              Approve &amp; Create GitHub Issue (Unavailable)
            </button>
            <button
              type="button"
              disabled
              title="Slack notification endpoint is not implemented in the backend yet"
              className="inline-flex cursor-not-allowed items-center gap-2 rounded-md border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-400 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-500"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Approve &amp; Notify Slack (Unavailable)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
