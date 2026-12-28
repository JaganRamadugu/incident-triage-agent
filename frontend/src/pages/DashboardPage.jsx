import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  Flame,
  PlusCircle,
  RefreshCw,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import StatCard from "../components/StatCard";
import { SeverityBadge, StatusBadge } from "../components/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "../components/StateNotice";
import { useTheme } from "../context/ThemeContext";
import { useIncidents } from "../hooks/useIncidents";
import { formatRelativeTime, normalizeSeverity, shortId } from "../utils/formatters";

const SEVERITY_CHART_ORDER = [
  { key: "critical", label: "Critical", color: "#ef4444" },
  { key: "high", label: "High", color: "#f59e0b" },
  { key: "medium", label: "Medium", color: "#6366f1" },
  { key: "low", label: "Low", color: "#64748b" },
];

export default function DashboardPage() {
  const { incidents, loading, error, reload } = useIncidents();
  const { theme } = useTheme();

  const metrics = useMemo(() => {
    const total = incidents.length;
    const investigating = incidents.filter(
      (i) => String(i.status || "").toLowerCase() === "investigating"
    ).length;
    const critical = incidents.filter(
      (i) => String(i.severity || "").toLowerCase() === "critical"
    ).length;
    const resolved = incidents.filter(
      (i) => String(i.status || "").toLowerCase() === "resolved"
    ).length;

    const counts = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const item of incidents) {
      const sev = normalizeSeverity(item.severity);
      if (sev in counts) {
        counts[sev] += 1;
      }
    }

    const chartData = SEVERITY_CHART_ORDER.map((entry) => ({
      name: entry.label,
      count: counts[entry.key],
      color: entry.color,
    }));

    return { total, investigating, critical, resolved, chartData };
  }, [incidents]);

  if (loading) {
    return <LoadingState label="Loading dashboard metrics..." />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={reload} />;
  }

  if (incidents.length === 0) {
    return (
      <EmptyState
        title="No incidents recorded yet"
        description="Submit your first production incident via the webhook form to start AI-assisted root-cause triage."
        action={
          <Link
            to="/incidents/new"
            className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <PlusCircle className="h-4 w-4" />
            Report Incident
          </Link>
        }
      />
    );
  }

  const recentIncidents = incidents.slice(0, 5);
  const isDark = theme === "dark";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Operations Overview
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Live metrics calculated from FastAPI incident records.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={reload}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <Link
            to="/incidents/new"
            className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            New Incident
          </Link>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Incidents"
          value={metrics.total}
          icon={AlertOctagon}
          tone="indigo"
        />
        <StatCard
          label="Active Investigations"
          value={metrics.investigating}
          icon={Activity}
          tone="amber"
        />
        <StatCard
          label="Critical Incidents"
          value={metrics.critical}
          icon={Flame}
          tone="red"
        />
        <StatCard
          label="Resolved Incidents"
          value={metrics.resolved}
          icon={CheckCircle2}
          tone="green"
        />
      </div>

      {/* Chart + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Severity Distribution
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Breakdown of stored incidents by reported severity
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={isDark ? "#1e293b" : "#e2e8f0"}
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fill: isDark ? "#94a3b8" : "#64748b", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: isDark ? "#94a3b8" : "#64748b", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: isDark ? "rgba(148,163,184,0.08)" : "rgba(15,23,42,0.04)" }}
                  contentStyle={{
                    backgroundColor: isDark ? "#0f172a" : "#ffffff",
                    borderColor: isDark ? "#1e293b" : "#e2e8f0",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: isDark ? "#f1f5f9" : "#0f172a",
                  }}
                />
                <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={56}>
                  {metrics.chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Recent Activity
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Latest incident events by timestamp
          </p>
          <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {recentIncidents.map((incident) => (
              <li key={incident.incident_id} className="py-3 first:pt-0 last:pb-0">
                <Link
                  to={`/incidents/${incident.incident_id}`}
                  className="group block rounded-md transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-slate-900 group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400">
                      {incident.service}
                    </span>
                    <StatusBadge status={incident.status} />
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {incident.error_type}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                    {formatRelativeTime(incident.timestamp)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Recent incidents table */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Recent Incidents
          </h3>
          <Link
            to="/incidents"
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
          >
            View all
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3 font-medium">Incident</th>
                <th className="px-5 py-3 font-medium">Service</th>
                <th className="px-5 py-3 font-medium">Error Type</th>
                <th className="px-5 py-3 font-medium">Severity</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Reported</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {recentIncidents.map((incident) => (
                <tr
                  key={incident.incident_id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <td className="px-5 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                    <Link
                      to={`/incidents/${incident.incident_id}`}
                      className="text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      {shortId(incident.incident_id)}
                    </Link>
                  </td>
                  <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">
                    {incident.service}
                  </td>
                  <td className="px-5 py-3 text-slate-600 dark:text-slate-300">
                    {incident.error_type}
                  </td>
                  <td className="px-5 py-3">
                    <SeverityBadge severity={incident.severity} />
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge status={incident.status} />
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-500 dark:text-slate-400">
                    {formatRelativeTime(incident.timestamp)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
