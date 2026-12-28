import { useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  FileCode2,
  GitCommitHorizontal,
  Info,
} from "lucide-react";
import { formatTimestamp, shortId } from "../utils/formatters";

const RELEVANCE_BADGE_STYLES = {
  high: "border-red-500/30 bg-red-500/10 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  medium:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  low: "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400",
};

function RelevanceBadge({ level, prefix = "" }) {
  const key = String(level || "low").toLowerCase();
  const classes = RELEVANCE_BADGE_STYLES[key] || RELEVANCE_BADGE_STYLES.low;
  const label = `${prefix}${key.charAt(0).toUpperCase()}${key.slice(1)}`;
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${classes}`}
    >
      {label}
    </span>
  );
}

function DiffSnippet({ patch }) {
  if (!patch) {
    return (
      <p className="px-3 py-2 text-xs italic text-slate-500 dark:text-slate-400">
        No diff patch available for this file.
      </p>
    );
  }

  const lines = patch.split("\n");
  return (
    <pre className="max-h-72 overflow-x-auto overflow-y-auto border-t border-slate-200 bg-slate-950 p-3 text-xs leading-relaxed text-slate-200 dark:border-slate-800">
      {lines.map((line, idx) => {
        let lineClass = "text-slate-300";
        if (line.startsWith("+") && !line.startsWith("+++")) {
          lineClass = "bg-emerald-500/15 text-emerald-300";
        } else if (line.startsWith("-") && !line.startsWith("---")) {
          lineClass = "bg-red-500/15 text-red-300";
        } else if (line.startsWith("@@")) {
          lineClass = "text-indigo-300";
        }
        return (
          <div key={idx} className={`whitespace-pre px-1 ${lineClass}`}>
            {line || " "}
          </div>
        );
      })}
    </pre>
  );
}

function CommitCard({ commit }) {
  const [expanded, setExpanded] = useState(false);
  const [openFiles, setOpenFiles] = useState({});
  const changedFiles = Array.isArray(commit.changed_files) ? commit.changed_files : [];
  const messageLines = String(commit.message || "(No commit message)").split("\n");
  const title = messageLines[0];
  const body = messageLines.slice(1).join("\n").trim();

  const hasScore = typeof commit.relevance_score === "number";
  const relevanceLevel = commit.relevance_level;
  const breakdown = commit.score_breakdown;

  const toggleFile = (fileKey) => {
    setOpenFiles((prev) => ({ ...prev, [fileKey]: !prev[fileKey] }));
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-start justify-between gap-4 p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
      >
        <div className="flex min-w-0 items-start gap-3">
          <div className="mt-0.5 rounded-md bg-slate-100 p-1.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <GitCommitHorizontal className="h-4 w-4" />
          </div>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                {title}
              </p>
              {relevanceLevel ? (
                <RelevanceBadge level={relevanceLevel} prefix="Relevance: " />
              ) : null}
              {hasScore ? (
                <span
                  title="Heuristic score (0-100) based on file paths, recency, and keyword overlap — not a probability"
                  className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
                >
                  Score: {commit.relevance_score}/100
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>{commit.author || "Unknown author"}</span>
              <span>•</span>
              <span>{formatTimestamp(commit.date)}</span>
              <span>•</span>
              <span className="font-mono text-slate-600 dark:text-slate-300">
                {shortId(commit.sha)}
              </span>
              <span>•</span>
              <span>
                {changedFiles.length} {changedFiles.length === 1 ? "file" : "files"} changed
              </span>
            </div>

            {commit.relevance_explanation ? (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                <span className="font-medium text-slate-700 dark:text-slate-200">Why ranked: </span>
                {commit.relevance_explanation}
              </p>
            ) : null}
          </div>
        </div>
        {expanded ? (
          <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
        ) : (
          <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
        )}
      </button>

      {expanded ? (
        <div className="border-t border-slate-200 p-4 dark:border-slate-800">
          {breakdown ? (
            <div className="mb-4 flex flex-wrap gap-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              <span>
                Files: <strong className="text-slate-800 dark:text-slate-200">{breakdown.file_relevance}/40</strong>
              </span>
              <span>
                Recency: <strong className="text-slate-800 dark:text-slate-200">{breakdown.recency}/25</strong>
              </span>
              <span>
                Symptom overlap: <strong className="text-slate-800 dark:text-slate-200">{breakdown.keyword_overlap}/35</strong>
              </span>
            </div>
          ) : null}

          {body ? (
            <pre className="mb-4 whitespace-pre-wrap rounded-md bg-slate-50 p-3 text-xs text-slate-700 dark:bg-slate-950 dark:text-slate-300">
              {body}
            </pre>
          ) : null}

          {changedFiles.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No file changes recorded for this commit.
            </p>
          ) : (
            <div className="space-y-2">
              {changedFiles.map((file, idx) => {
                const fileKey = `${file.filename}-${idx}`;
                const isOpen = !!openFiles[fileKey];
                return (
                  <div
                    key={fileKey}
                    className="overflow-hidden rounded-md border border-slate-200 dark:border-slate-800"
                  >
                    <button
                      type="button"
                      onClick={() => toggleFile(fileKey)}
                      className="flex w-full items-center justify-between gap-2 bg-slate-50 px-3 py-2 text-left text-xs hover:bg-slate-100 dark:bg-slate-950 dark:hover:bg-slate-800/70"
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <FileCode2 className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                        <span className="truncate font-mono text-slate-800 dark:text-slate-200">
                          {file.filename}
                        </span>
                        {file.file_relevance ? (
                          <RelevanceBadge level={file.file_relevance} />
                        ) : null}
                        {file.status ? (
                          <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {file.status}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 items-center gap-3 font-mono text-[11px]">
                        <span className="text-emerald-600 dark:text-emerald-400">
                          +{file.additions ?? 0}
                        </span>
                        <span className="text-red-600 dark:text-red-400">
                          -{file.deletions ?? 0}
                        </span>
                        {isOpen ? (
                          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                        )}
                      </div>
                    </button>
                    {file.file_relevance_reason ? (
                      <div className="border-t border-slate-200/70 bg-white px-3 py-1 text-[11px] text-slate-500 dark:border-slate-800/70 dark:bg-slate-900 dark:text-slate-400">
                        Classification: {file.file_relevance_reason}
                      </div>
                    ) : null}
                    {isOpen ? <DiffSnippet patch={file.patch} /> : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

export default function GitHubEvidencePanel({ commits = [], githubError, repository }) {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
        <p>
          Commits shown existed at or before the incident timestamp and are ranked by a{" "}
          <strong>heuristic relevance score (0–100)</strong>, not a probability. A high relevance
          score highlights commits worth inspecting first — it does not confirm causation.
        </p>
      </div>

      {githubError ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">GitHub evidence notice</p>
            <p className="mt-0.5">{githubError}</p>
          </div>
        </div>
      ) : null}

      {!commits || commits.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
          {repository
            ? "No eligible commits at or before the incident timestamp were returned."
            : "No GitHub repository was attached to this incident."}
        </div>
      ) : (
        <div className="space-y-3">
          {commits.map((commit, index) => (
            <CommitCard key={commit.sha || index} commit={commit} />
          ))}
        </div>
      )}
    </div>
  );
}
