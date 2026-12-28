import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  CheckSquare,
  Clock,
  GitBranch,
  History,
  Info,
  Loader2,
  Play,
  Sparkles,
} from "lucide-react";
import ApprovalReadinessCard from "../components/ApprovalReadinessCard";
import GitHubEvidencePanel from "../components/GitHubEvidencePanel";
import { ErrorState, LoadingState } from "../components/StateNotice";
import { PriorityBadge, SeverityBadge, StatusBadge } from "../components/StatusBadge";
import {
  createApprovalRequest,
  decideApprovalRequest,
  extractApiError,
  fetchIncidentApprovals,
  fetchIncidentById,
  fetchIncidentReports,
  investigateIncident,
  updateIncidentStatus,
} from "../services/api";
import { formatTimestamp, shortId } from "../utils/formatters";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "diagnosis", label: "AI Diagnosis" },
  { id: "github", label: "GitHub Evidence" },
  { id: "approvals", label: "Approvals" },
];

export default function IncidentInvestigationPage() {
  const { incidentId } = useParams();
  const [incident, setIncident] = useState(null);
  const [reports, setReports] = useState([]);
  const [selectedReportId, setSelectedReportId] = useState(null);
  const [approvals, setApprovals] = useState([]);
  const [creatingAction, setCreatingAction] = useState(null);
  const [decidingId, setDecidingId] = useState(null);
  const [approvalError, setApprovalError] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reportsError, setReportsError] = useState(null);

  const [investigating, setInvestigating] = useState(false);
  const [investigateError, setInvestigateError] = useState(null);

  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);

  const [activeTab, setActiveTab] = useState("overview");

  const loadIncidentAndReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    setReportsError(null);
    try {
      const data = await fetchIncidentById(incidentId);
      setIncident(data);

      try {
        const history = await fetchIncidentReports(incidentId);
        setReports(history);
        setSelectedReportId(history.length > 0 ? history[0].report_id : null);
      } catch (repErr) {
        setReportsError(extractApiError(repErr, "Failed to load investigation history"));
        setReports([]);
        setSelectedReportId(null);
      }

      try {
        const approvalList = await fetchIncidentApprovals(incidentId);
        setApprovals(approvalList);
      } catch (appErr) {
        setApprovalError(extractApiError(appErr, "Failed to load approval requests"));
        setApprovals([]);
      }
    } catch (err) {
      setError(extractApiError(err, "Failed to load incident details"));
    } finally {
      setLoading(false);
    }
  }, [incidentId]);

  useEffect(() => {
    loadIncidentAndReports();
  }, [loadIncidentAndReports]);

  const handleRunInvestigation = async () => {
    setInvestigating(true);
    setInvestigateError(null);
    setReportsError(null);
    setStatusMessage(null);
    try {
      const data = await investigateIncident(incidentId);
      const history = await fetchIncidentReports(incidentId);
      setReports(history);
      if (data?.report_id) {
        setSelectedReportId(data.report_id);
      } else if (history.length > 0) {
        setSelectedReportId(history[0].report_id);
      }
      setIncident((prev) => (prev ? { ...prev, status: data?.status || "investigating" } : prev));
      setActiveTab("diagnosis");
    } catch (err) {
      setInvestigateError(extractApiError(err, "Investigation failed"));
    } finally {
      setInvestigating(false);
    }
  };

  const handleStatusChange = async (event) => {
    const nextStatus = event.target.value;
    setUpdatingStatus(true);
    setStatusMessage(null);
    setInvestigateError(null);
    try {
      const res = await updateIncidentStatus(incidentId, nextStatus);
      setIncident((prev) => (prev ? { ...prev, status: res?.status || nextStatus } : prev));
      setStatusMessage(`Status updated to ${res?.status || nextStatus}.`);
    } catch (err) {
      setInvestigateError(extractApiError(err, "Failed to update status"));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleCreateProposal = async (actionType) => {
    if (!activeReport) return;
    setCreatingAction(actionType);
    setApprovalError(null);
    try {
      await createApprovalRequest(incidentId, {
        report_id: activeReport.report_id,
        action_type: actionType,
      });
      const updated = await fetchIncidentApprovals(incidentId);
      setApprovals(updated);
      setActiveTab("approvals");
    } catch (err) {
      setApprovalError(extractApiError(err, "Failed to create action proposal"));
    } finally {
      setCreatingAction(null);
    }
  };

  const handleApprovalDecision = async (approval, decision, reviewerComment) => {
    setDecidingId(approval.approval_id);
    setApprovalError(null);
    try {
      await decideApprovalRequest(approval.approval_id, {
        decision,
        reviewer_comment: reviewerComment,
        expected_payload_hash: approval.payload_hash,
      });
      const updated = await fetchIncidentApprovals(incidentId);
      setApprovals(updated);
    } catch (err) {
      setApprovalError(extractApiError(err, "Failed to submit decision"));
    } finally {
      setDecidingId(null);
    }
  };

  if (loading) {
    return <LoadingState label="Loading incident and investigation history..." />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={loadIncidentAndReports} />;
  }

  if (!incident) {
    return <ErrorState message="Incident not found." />;
  }

  const activeReport =
    reports.find((r) => r.report_id === selectedReportId) || reports[0] || null;
  const isLatestSelected =
    activeReport && reports.length > 0 && activeReport.report_id === reports[0].report_id;

  const aiDiagnosis = activeReport?.ai_diagnosis;
  const rootCauses = Array.isArray(aiDiagnosis?.possible_root_causes)
    ? aiDiagnosis.possible_root_causes
    : [];
  const recommendedChecks = Array.isArray(aiDiagnosis?.recommended_checks)
    ? aiDiagnosis.recommended_checks
    : [];
  const supportingEvidence = Array.isArray(aiDiagnosis?.evidence) ? aiDiagnosis.evidence : [];
  const signals = Array.isArray(activeReport?.signals) ? activeReport.signals : [];
  const steps = Array.isArray(activeReport?.steps) ? activeReport.steps : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/incidents"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Incidents
        </Link>
      </div>

      {/* Incident Header Card */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge severity={incident.severity} />
              <StatusBadge status={incident.status} />
              <PriorityBadge priority={activeReport?.priority} />
              <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {incident.environment}
              </span>
            </div>

            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              {incident.service} — {incident.error_type}
            </h2>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>
                ID: <code className="font-mono">{incident.incident_id}</code>
              </span>
              <span>Reported: {formatTimestamp(incident.timestamp)}</span>
              {incident.repository ? (
                <span className="inline-flex items-center gap-1">
                  <GitBranch className="h-3.5 w-3.5" />
                  <code className="font-mono">{incident.repository}</code>
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor="incident-status"
                className="text-xs font-medium text-slate-500 dark:text-slate-400"
              >
                Status
              </label>
              <select
                id="incident-status"
                value={incident.status}
                disabled={updatingStatus || investigating}
                onChange={handleStatusChange}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="received">received</option>
                <option value="investigating">investigating</option>
                <option value="resolved">resolved</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleRunInvestigation}
              disabled={investigating}
              className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {investigating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Investigating...
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  {reports.length > 0 ? "Re-run Investigation" : "Start Investigation"}
                </>
              )}
            </button>
          </div>
        </div>

        {statusMessage ? (
          <p className="mt-3 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            {statusMessage}
          </p>
        ) : null}

        {investigateError ? (
          <div className="mt-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{investigateError}</span>
          </div>
        ) : null}
      </div>

      {/* Investigation History Selector */}
      {reportsError ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{reportsError}</span>
        </div>
      ) : null}

      {reports.length > 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <History className="h-4 w-4 text-indigo-500" />
              <span>Investigation History ({reports.length})</span>
              {isLatestSelected ? (
                <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  Latest
                </span>
              ) : (
                <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  Historical
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="report-select" className="text-xs text-slate-500 dark:text-slate-400">
                Viewing report:
              </label>
              <select
                id="report-select"
                value={activeReport?.report_id || ""}
                onChange={(e) => setSelectedReportId(e.target.value)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {reports.map((report, idx) => (
                  <option key={report.report_id} value={report.report_id}>
                    {idx === 0 ? "[Latest] " : ""}
                    {formatTimestamp(report.created_at)} — {report.priority || "N/A"} (
                    {shortId(report.report_id)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {activeReport ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />
                Saved: {formatTimestamp(activeReport.created_at)}
              </span>
              <span>
                Report ID: <code className="font-mono">{activeReport.report_id}</code>
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      {investigating ? (
        <div className="flex items-center gap-3 rounded-lg border border-indigo-200 bg-indigo-50/70 p-4 text-sm text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-200">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          <span>
            Running LangGraph triage, time-aware GitHub commit correlation, and Gemini diagnosis...
          </span>
        </div>
      ) : null}

      {!activeReport && !investigating ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
          <div>
            <p className="font-medium text-slate-900 dark:text-slate-100">
              No saved investigation reports for this incident yet
            </p>
            <p className="mt-0.5">
              Click <strong>Start Investigation</strong> to run the LangGraph workflow and persist
              the report to SQLite.
            </p>
          </div>
        </div>
      ) : null}

      {/* Tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800">
        <nav className="-mb-px flex gap-6" aria-label="Investigation sections">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`border-b-2 pb-3 text-sm font-medium transition-colors ${
                  isActive
                    ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400"
                    : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200"
                }`}
              >
                {tab.label}
                {tab.id === "github" && activeReport?.github_evidence?.length ? (
                  <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {activeReport.github_evidence.length}
                  </span>
                ) : null}
                {tab.id === "approvals" && approvals.length > 0 ? (
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                    {approvals.filter((a) => a.status === "pending").length > 0
                      ? `${approvals.filter((a) => a.status === "pending").length} pending`
                      : approvals.length}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Tab content */}
      {activeTab === "overview" ? (
        <div className="space-y-6">
          <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Error Details
            </h3>
            <p className="mt-2 rounded-md border border-red-200/80 bg-red-50/60 p-3 font-mono text-xs text-red-900 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-200">
              {incident.error_message}
            </p>

            <h4 className="mt-4 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Stack Trace
            </h4>
            {incident.stack_trace ? (
              <pre className="mt-2 max-h-80 overflow-x-auto rounded-md border border-slate-200 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-200 dark:border-slate-800">
                {incident.stack_trace}
              </pre>
            ) : (
              <p className="mt-2 text-xs italic text-slate-500 dark:text-slate-400">
                No stack trace provided.
              </p>
            )}
          </div>

          {activeReport ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Triage Summary &amp; Signals
                </h3>
                {activeReport.summary ? (
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                    {activeReport.summary}
                  </p>
                ) : null}
                <div className="mt-4 flex flex-wrap gap-2">
                  {signals.length > 0 ? (
                    signals.map((sig) => (
                      <span
                        key={sig}
                        className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-mono text-xs text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
                      >
                        {sig}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-500">No signals detected.</span>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Recommended Investigation Plan
                </h3>
                <ol className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                  {steps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          ) : null}

          <ApprovalReadinessCard
            activeReport={activeReport}
            approvals={approvals}
            creatingAction={creatingAction}
            decidingId={decidingId}
            approvalError={approvalError}
            onCreateProposal={handleCreateProposal}
            onDecision={handleApprovalDecision}
          />
        </div>
      ) : null}

      {activeTab === "diagnosis" ? (
        <div className="space-y-6">
          {!aiDiagnosis ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
              Run an investigation to generate AI root-cause hypotheses and recommended checks.
            </div>
          ) : (
            <>
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                <Bot className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">AI-Generated Hypotheses (Unverified)</p>
                  <p className="mt-0.5">
                    Possible root causes and confidence values are model estimates (not calibrated
                    probabilities). Verify with logs, metrics, and the checks below before
                    confirming a root cause.
                  </p>
                </div>
              </div>

              {aiDiagnosis.overall_summary ? (
                <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-indigo-500" />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Overall Assessment
                    </h3>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {aiDiagnosis.overall_summary}
                  </p>
                </div>
              ) : null}

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Possible Root Causes
                </h3>
                {rootCauses.map((rc, idx) => {
                  const pct = Math.round((Number(rc.confidence) || 0) * 100);
                  return (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {rc.cause}
                        </h4>
                        <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300">
                          Model Est.: {pct}%
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400"
                          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                        />
                      </div>
                      <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        {rc.reasoning}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Recommended Verification Checks
                  </h3>
                  {recommendedChecks.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">No checks provided.</p>
                  ) : (
                    <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                      {recommendedChecks.map((check, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
                          <span>{check}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Supporting Evidence Cited
                  </h3>
                  {supportingEvidence.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">No supporting evidence cited.</p>
                  ) : (
                    <ul className="mt-3 list-disc space-y-1.5 pl-4 text-sm text-slate-600 dark:text-slate-300">
                      {supportingEvidence.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      ) : null}

      {activeTab === "github" ? (
        <GitHubEvidencePanel
          commits={activeReport?.github_evidence || []}
          githubError={activeReport?.github_error}
          repository={incident.repository}
        />
      ) : null}

      {activeTab === "approvals" ? (
        <ApprovalReadinessCard
          activeReport={activeReport}
          approvals={approvals}
          creatingAction={creatingAction}
          decidingId={decidingId}
          approvalError={approvalError}
          onCreateProposal={handleCreateProposal}
          onDecision={handleApprovalDecision}
        />
      ) : null}
    </div>
  );
}
