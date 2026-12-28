import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  GitPullRequest,
  Loader2,
  MessageSquare,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { formatTimestamp, shortId } from "../utils/formatters";

const APPROVAL_STATUS_STYLES = {
  pending:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  approved:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  rejected:
    "border-red-500/30 bg-red-500/10 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  executed:
    "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
  failed:
    "border-red-500/30 bg-red-500/10 text-red-700 dark:bg-red-500/15 dark:text-red-300",
};

const ACTION_LABELS = {
  github_issue: "GitHub Issue",
  slack_notification: "Slack Notification",
};

function ExecutionStatusLabel({ approval }) {
  if (approval.status === "approved" && approval.execution_status === "awaiting_integration") {
    return (
      <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
        Approved — awaiting integration (not executed)
      </span>
    );
  }
  if (approval.status === "rejected") {
    return (
      <span className="text-xs font-medium text-red-600 dark:text-red-400">
        Rejected — external execution blocked
      </span>
    );
  }
  if (approval.status === "pending") {
    return (
      <span className="text-xs text-slate-500 dark:text-slate-400">
        Not executed — awaiting human review
      </span>
    );
  }
  return (
    <span className="text-xs text-slate-600 dark:text-slate-300">
      {approval.execution_result || approval.execution_status}
    </span>
  );
}

function PayloadPreview({ approval }) {
  const payload = approval.proposed_payload || {};
  if (approval.action_type === "github_issue") {
    return (
      <div className="space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-slate-500 dark:text-slate-400">Repository:</span>
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800 dark:bg-slate-800 dark:text-slate-200">
            {payload.repository || "Not configured"}
          </code>
        </div>
        <div>
          <span className="font-medium text-slate-500 dark:text-slate-400">Title:</span>
          <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
            {payload.title}
          </p>
        </div>
        {Array.isArray(payload.labels) && payload.labels.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {payload.labels.map((label) => (
              <span
                key={label}
                className="rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                {label}
              </span>
            ))}
          </div>
        ) : null}
        <pre className="max-h-64 overflow-x-auto overflow-y-auto whitespace-pre-wrap rounded-md border border-slate-200 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200 dark:border-slate-800">
          {payload.body}
        </pre>
      </div>
    );
  }

  return (
    <div className="space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-slate-500 dark:text-slate-400">Target channel:</span>
        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800 dark:bg-slate-800 dark:text-slate-200">
          {payload.channel || "#incident-triage"}
        </code>
      </div>
      <pre className="max-h-64 overflow-x-auto overflow-y-auto whitespace-pre-wrap rounded-md border border-slate-200 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200 dark:border-slate-800">
        {payload.message}
      </pre>
    </div>
  );
}

function ApprovalCard({ approval, onDecision, decidingId }) {
  const [expanded, setExpanded] = useState(approval.status === "pending");
  const [comment, setComment] = useState("");
  const isPending = approval.status === "pending";
  const isBusy = decidingId === approval.approval_id;
  const statusClasses =
    APPROVAL_STATUS_STYLES[approval.status] || APPROVAL_STATUS_STYLES.pending;
  const ActionIcon =
    approval.action_type === "github_issue" ? GitPullRequest : MessageSquare;

  return (
    <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-start justify-between gap-4 p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40"
      >
        <div className="flex min-w-0 items-start gap-3">
          <div className="mt-0.5 rounded-md bg-slate-100 p-1.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <ActionIcon className="h-4 w-4" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {ACTION_LABELS[approval.action_type] || approval.action_type}
              </span>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize ${statusClasses}`}
              >
                {approval.status}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>
                Incident: <code className="font-mono">{shortId(approval.incident_id)}</code>
              </span>
              <span>
                Report: <code className="font-mono">{shortId(approval.report_id)}</code>
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {formatTimestamp(approval.requested_at)}
              </span>
            </div>
            <ExecutionStatusLabel approval={approval} />
          </div>
        </div>
        {expanded ? (
          <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
        ) : (
          <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
        )}
      </button>

      {expanded ? (
        <div className="space-y-4 border-t border-slate-200 p-4 dark:border-slate-800">
          <PayloadPreview approval={approval} />

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              Approval ID: <code className="font-mono">{approval.approval_id}</code>
            </span>
            <span>
              Payload SHA-256:{" "}
              <code className="font-mono">{shortId(approval.payload_hash)}</code>
            </span>
          </div>

          {approval.reviewed_at ? (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950">
              <p className="font-medium text-slate-700 dark:text-slate-200">
                Reviewed on {formatTimestamp(approval.reviewed_at)}
              </p>
              {approval.reviewer_comment ? (
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  Comment: {approval.reviewer_comment}
                </p>
              ) : (
                <p className="mt-1 italic text-slate-400">No reviewer comment provided.</p>
              )}
            </div>
          ) : null}

          {isPending ? (
            <div className="space-y-3 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div>
                <label
                  htmlFor={`comment-${approval.approval_id}`}
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Reviewer comment <span className="text-slate-400">(optional)</span>
                </label>
                <input
                  id={`comment-${approval.approval_id}`}
                  type="text"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Note why you are approving or rejecting this proposal..."
                  disabled={isBusy}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    onDecision(approval, "approve", comment.trim() || null)
                  }
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  Approve Proposal
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    onDecision(approval, "reject", comment.trim() || null)
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-800 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/40"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Reject Proposal
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default function ApprovalReadinessCard({
  activeReport,
  approvals = [],
  creatingAction,
  decidingId,
  approvalError,
  onCreateProposal,
  onDecision,
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3">
          <div className="rounded-md bg-indigo-50 p-2 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div className="flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Human-in-the-Loop Action Proposals
              </h3>
              <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                Proposal &amp; Approval Only — No Auto-Execution
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Generate action proposals from the selected investigation report for human review.
              External GitHub Issue creation and Slack notification execution are{" "}
              <strong>not implemented yet</strong>; approved proposals remain marked{" "}
              <em>Approved — awaiting integration</em>.
            </p>

            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={!activeReport || !!creatingAction}
                onClick={() => onCreateProposal("github_issue")}
                className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                {creatingAction === "github_issue" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <GitPullRequest className="h-3.5 w-3.5" />
                )}
                Propose GitHub Issue
              </button>
              <button
                type="button"
                disabled={!activeReport || !!creatingAction}
                onClick={() => onCreateProposal("slack_notification")}
                className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                {creatingAction === "slack_notification" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <MessageSquare className="h-3.5 w-3.5" />
                )}
                Propose Slack Notification
              </button>
            </div>
            {!activeReport ? (
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                Run an investigation first to create proposals grounded in a persisted report.
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {approvalError ? (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{approvalError}</span>
        </div>
      ) : null}

      <div className="space-y-3">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Approval History ({approvals.length})
        </h4>
        {approvals.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
            No action proposals have been created for this incident yet.
          </div>
        ) : (
          approvals.map((approval) => (
            <ApprovalCard
              key={approval.approval_id}
              approval={approval}
              onDecision={onDecision}
              decidingId={decidingId}
            />
          ))
        )}
      </div>
    </div>
  );
}
