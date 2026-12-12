import { notify } from "@/lib/notify";
// Purpose: IssuesPage implements this source module.
import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Plus,
  X,
  MessageSquare,
  ShieldAlert,
} from "lucide-react";
import { GlassButton } from "@/components/glass/GlassButton";
import { GlassModal } from "@/components/glass/GlassModal";
import { EmptyState } from "@/components/common/EmptyState";
import { cn, isEventComplete } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
import { PageTitle } from "@/components/ui/PageTitle";

import { getApiBase } from "@/lib/api";
const API_BASE = getApiBase();

const finished = (issue) => ["Closed", "Resolved"].includes(issue.status);
const statusLabel = (status) =>
  status === "Resolved" ? "Fixed" : status.replaceAll("_", " ");

const severity = {
  Critical: "bg-red-100 text-red-800",
  High: "bg-orange-100 text-orange-800",
  Medium: "bg-amber-100 text-amber-800",
  Low: "bg-blue-100 text-blue-800",
};
const issueTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
});

// Renders issue tracking for the active event.
export function IssuesPage() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [issues, setIssues] = useState([]);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [resolveModalOpen, setResolveModalOpen] = useState(false);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [targetIssue, setTargetIssue] = useState(null);

  // New Issue State
  const [newTitle, setNewTitle] = useState("");
  const [newPriority, setNewPriority] = useState("Medium");
  const [newNotes, setNewNotes] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const token = useAppStore((state) => state.token);
  const activeEvent = useAppStore((state) => state.activeEvent);
  const isOrganizer = useAppStore((state) => state.role === "lead");
  const eventIsComplete = isEventComplete(activeEvent, new Date());

  // Loads persisted issues for the active event.
  useEffect(() => {
    if (!activeEvent?.id || !token) return;
    fetch(`${API_BASE}/events/${activeEvent.id}/issues`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error);
        return payload;
      })
      .then((payload) => setIssues(payload.issues || []))
      .catch((loadError) => setError(loadError.message));
  }, [activeEvent?.id, token]);

  // Resolution Feedback State (Mandatory)
  const [feedback, setFeedback] = useState("");
  const priorities = Object.keys(severity);
  const visibleIssues = issues
    .filter(
      (issue) =>
        (filter === "All" || issue.status === filter) &&
        [
          issue.title,
          issue.description,
          issue.priority,
          issue.reporterUser?.name,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(finished(a)) - Number(finished(b)) ||
        priorities.indexOf(a.priority) - priorities.indexOf(b.priority) ||
        new Date(b.createdAt) - new Date(a.createdAt),
    );

  // Opens read-only details for a resolved issue.
  const handleOpenView = (issue) => {
    setTargetIssue(issue);
    setViewModalOpen(true);
  };

  const handleCreateIssue = async (e) => {
    e.preventDefault();
    if (eventIsComplete || isSubmitting) return;
    if (!newTitle.trim()) return;

    setIsSubmitting(true);
    try {
      const response = await fetch(
        `${API_BASE}/events/${activeEvent.id}/issues`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: newTitle.trim(),
            priority: newPriority,
            description: newNotes.trim() || undefined,
          }),
        },
      );
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error || "Failed to report issue.");
        return;
      }
      notify("Issue reported");
      setIssues((previous) => {
        if (previous.some((item) => item.id === payload.issue.id)) {
          return previous;
        }
        return [payload.issue, ...previous];
      });
      setCreateModalOpen(false);
      setNewTitle("");
      setNewNotes("");
      setError("");
    } catch (err) {
      setError(err.message || "Failed to report issue.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const [outcome, setOutcome] = useState("Resolved");
  const closing = outcome === "Closed";
  const handleOpenResolve = (iss, status) => {
    setError("");
    setOutcome(status);
    setTargetIssue(iss);
    setFeedback("");
    setResolveModalOpen(true);
  };

  const updateStatus = async (target, status, note = "") => {
    if (
      !isOrganizer ||
      eventIsComplete ||
      isResolving ||
      !target ||
      target.eventId !== activeEvent.id
    )
      return;
    setError("");
    setIsResolving(true);
    try {
      const response = await fetch(
        `${API_BASE}/events/${activeEvent.id}/issues/${target.id}/status`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ status, feedback: note.trim() }),
        },
      );
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error || "Failed to update issue.");
        return;
      }
      notify("Issue marked " + statusLabel(status));
      setIssues((prev) =>
        prev.map((issue) => (issue.id === target.id ? payload.issue : issue)),
      );
      setResolveModalOpen(false);
      setTargetIssue(null);
      setFeedback("");
    } catch (err) {
      setError(err.message || "Failed to update issue.");
    } finally {
      setIsResolving(false);
    }
  };

  return (
    <div className="space-y-8 w-full max-w-[1360px] mx-auto pb-16 pt-1 text-token-primary">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <PageTitle>Operational Issues</PageTitle>
          <p className="mt-1 type-sm text-token-secondary weight-medium">
            Report incidents and track their resolution.
          </p>
        </div>
        <GlassButton
          variant="primary"
          icon={<Plus size={16} strokeWidth={2} />}
          onClick={() => setCreateModalOpen(true)}
          disabled={eventIsComplete}
          className="rounded-full"
        >
          Report Issue
        </GlassButton>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-token-error/20 bg-token-error/10 px-4 py-3 type-xs weight-semibold text-token-error"
        >
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          aria-label="Search issues"
          placeholder="Search issues, reporters or priority"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="field-token min-w-0 flex-1 rounded-full h-10 px-4 type-xs"
        />
        <select
          aria-label="Issue status"
          className="field-token rounded-full px-3 type-xs"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="All">All statuses</option>
          <option>Open</option>
          <option value="In_Progress">In Progress</option>
          <option value="Resolved">Fixed</option>
          <option>Closed</option>
        </select>
      </div>
      {issues.length && !visibleIssues.length ? (
        <button
          onClick={() => {
            setQuery("");
            setFilter("All");
          }}
        >
          No matches · Clear filters
        </button>
      ) : issues.length === 0 ? (
        <EmptyState
          icon={ShieldAlert}
          title="No operational issues reported"
          description="Log equipment glitches, power drops, or floor incidents. Anyone can report an incident."
          actionLabel="Report Issue"
          onAction={
            eventIsComplete ? undefined : () => setCreateModalOpen(true)
          }
        />
      ) : (
        <div className="space-y-3">
          {visibleIssues.map((iss) => (
            <div
              key={iss.id}
              className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl surface-card-token border border-token p-3.5 shadow-token-card"
            >
              <div className="flex items-start gap-4 min-w-0">
                <div
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl",
                    iss.status === "Resolved"
                      ? "bg-token-success/10 text-token-success"
                      : iss.status === "Closed"
                        ? "field-token text-token-secondary"
                        : "bg-token-error/10 text-token-error",
                  )}
                >
                  {iss.status === "Closed" ? (
                    <X size={20} />
                  ) : iss.status === "Resolved" ? (
                    <CheckCircle2 size={20} />
                  ) : (
                    <AlertCircle size={20} />
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <h4 className="type-sm weight-bold text-token-primary truncate">
                      {iss.title}
                    </h4>
                    <span
                      className={cn(
                        "type-10 weight-extrabold uppercase px-2 py-0.5 rounded-full",
                        severity[iss.priority],
                      )}
                    >
                      {iss.priority}
                    </span>
                  </div>
                  <p className="type-xs weight-medium text-token-muted">
                    Reported by{" "}
                    <span className="weight-bold text-token-primary">
                      {iss.reporterUser?.name || "Unknown user"}
                    </span>{" "}
                    · {issueTime.format(new Date(iss.createdAt))} IST
                    {iss.resolvedAt && (
                      <>
                        {" "}
                        · {statusLabel(iss.status)}{" "}
                        {issueTime.format(new Date(iss.resolvedAt))} IST
                      </>
                    )}
                  </p>
                  <p className="type-xs weight-medium text-token-secondary italic">
                    {iss.description || "No notes provided."}
                  </p>
                  {finished(iss) && iss.mandatoryResolutionFeedback && (
                    <p
                      className={cn(
                        "type-xs weight-medium p-2 rounded-xl mt-1",
                        iss.status === "Closed"
                          ? "field-token text-token-secondary"
                          : "text-token-success bg-token-success/10",
                      )}
                    >
                      <span className="weight-bold">
                        {iss.status === "Closed" ? "Closed because" : "Fix"} ·
                      </span>{" "}
                      {iss.mandatoryResolutionFeedback}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
                <span
                  className={cn(
                    "rounded-full px-3 py-1 type-xs weight-bold border",
                    iss.status === "Resolved"
                      ? "bg-token-success/10 text-token-success border-token-success/20"
                      : "field-token text-token-primary border-token",
                  )}
                >
                  {statusLabel(iss.status)}
                </span>

                {finished(iss) && (
                  <GlassButton
                    type="button"
                    onClick={() => handleOpenView(iss)}
                    className="h-8 px-3.5 type-xs weight-bold rounded-full min-h-0"
                  >
                    View
                  </GlassButton>
                )}
                {isOrganizer && !finished(iss) && !eventIsComplete && (
                  <>
                    {iss.status === "Open" && (
                      <GlassButton
                        variant="primary"
                        disabled={isResolving}
                        onClick={() => updateStatus(iss, "In_Progress")}
                        className="h-8 px-3.5 type-xs rounded-full min-h-0"
                      >
                        Mark in progress
                      </GlassButton>
                    )}
                    <GlassButton
                      disabled={isResolving}
                      onClick={() => handleOpenResolve(iss, "Closed")}
                      className="h-8 px-3.5 type-xs rounded-full min-h-0"
                    >
                      Close
                    </GlassButton>
                    <GlassButton
                      disabled={isResolving}
                      variant="success"
                      icon={<CheckCircle2 size={14} />}
                      onClick={() => handleOpenResolve(iss, "Resolved")}
                      className="h-8 px-3.5 type-xs rounded-full min-h-0"
                    >
                      Mark fixed
                    </GlassButton>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CREATE ISSUE MODAL */}
      <GlassModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Report Operational Issue"
      >
        <form onSubmit={handleCreateIssue} className="space-y-4 pt-2">
          <div>
            <label className="type-xs weight-bold text-token-primary">
              Issue Summary / Title
            </label>
            <input
              type="text"
              required
              placeholder="e.g. WiFi latency drop in Lab C"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="mt-1 h-10 w-full rounded-2xl field-token border border-token px-3.5 type-xs weight-semibold text-token-primary outline-none"
            />
          </div>

          <div>
            <div>
              <label className="type-xs weight-bold text-token-primary">
                Priority
              </label>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value)}
                className="mt-1 h-10 w-full rounded-2xl field-token border border-token px-3 type-xs weight-semibold text-token-primary outline-none cursor-pointer"
              >
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>

          <div>
            <label className="type-xs weight-bold text-token-primary">
              Incident Details / Notes
            </label>
            <textarea
              rows={3}
              placeholder="Describe what happened and affected venue location..."
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              className="mt-1 w-full rounded-2xl field-token border border-token p-3 type-xs weight-medium text-token-primary outline-none resize-none"
            />
          </div>

          <div className="mt-6 flex justify-end gap-3 pt-2">
            <GlassButton
              type="button"
              onClick={() => setCreateModalOpen(false)}
              disabled={isSubmitting}
              className="h-9 type-xs rounded-full"
            >
              Cancel
            </GlassButton>
            <GlassButton
              type="submit"
              variant="primary"
              disabled={isSubmitting || !newTitle.trim()}
              icon={isSubmitting ? null : <Plus size={15} />}
              className="h-9 type-xs rounded-full disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? "Submitting..." : "Submit Issue"}
            </GlassButton>
          </div>
        </form>
      </GlassModal>

      {/* RESOLVED ISSUE DETAILS MODAL */}
      <GlassModal
        open={viewModalOpen}
        onClose={() => setViewModalOpen(false)}
        title="Issue Details"
        className="w-full max-w-xl"
      >
        <div className="space-y-5 pt-2">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl field-token p-4">
              <p className="type-11 weight-medium text-token-muted">Title</p>
              <p className="mt-1 type-sm weight-bold text-token-primary">
                {targetIssue?.title}
              </p>
            </div>
            <div className="rounded-2xl field-token p-4">
              <p className="type-11 weight-medium text-token-muted">Priority</p>
              <p className="mt-1 type-sm weight-bold text-token-primary">
                {targetIssue?.priority}
              </p>
            </div>
            <div className="rounded-2xl field-token p-4">
              <p className="type-11 weight-medium text-token-muted">
                Reported by
              </p>
              <p className="mt-1 type-sm weight-bold text-token-primary">
                {targetIssue?.reporterUser?.name || "Unknown user"}
              </p>
            </div>
          </div>
          <div className="rounded-2xl field-token p-4">
            <p className="type-11 weight-medium text-token-muted">Notes</p>
            <p className="mt-1 type-sm text-token-secondary">
              {targetIssue?.description || "No notes provided."}
            </p>
          </div>
          <div className="rounded-2xl field-token p-4">
            <p className="type-11 weight-medium text-token-muted">
              {targetIssue?.status === "Closed"
                ? "Reason for closing"
                : "Fix details"}
            </p>
            <p className="mt-1 type-sm text-token-primary">
              {targetIssue?.mandatoryResolutionFeedback ||
                "No feedback provided."}
            </p>
          </div>
          <div className="flex justify-end pt-2">
            <GlassButton
              type="button"
              onClick={() => setViewModalOpen(false)}
              className="h-9 type-xs rounded-full"
            >
              Close
            </GlassButton>
          </div>
        </div>
      </GlassModal>

      {/* MANDATORY RESOLUTION FEEDBACK MODAL */}
      <GlassModal
        open={resolveModalOpen}
        onClose={() => setResolveModalOpen(false)}
        title={closing ? "Close incorrect report" : "Mark issue as fixed"}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateStatus(targetIssue, outcome, feedback);
          }}
          className="space-y-4 pt-2"
        >
          <p className="type-sm weight-bold text-token-primary">
            {targetIssue?.title}
          </p>
          {error && (
            <p role="alert" className="text-token-error type-xs">
              {error}
            </p>
          )}
          <div>
            <label
              htmlFor="issue-note"
              className="type-xs weight-bold text-token-primary"
            >
              {closing
                ? "Why was this flagged incorrectly?"
                : "How was the issue fixed?"}{" "}
              (required)
            </label>
            <textarea
              id="issue-note"
              rows={4}
              required
              placeholder={
                closing
                  ? "e.g. Duplicate report for the same incident."
                  : "e.g. Replaced the faulty power cable."
              }
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              className="mt-1 w-full rounded-2xl field-token border border-token p-3.5 type-xs weight-medium text-token-primary outline-none resize-none"
            />
          </div>

          <div className="mt-6 flex justify-end gap-3 pt-2">
            <GlassButton
              type="button"
              onClick={() => setResolveModalOpen(false)}
              disabled={isResolving}
              className="h-9 type-xs rounded-full"
            >
              Cancel
            </GlassButton>
            <GlassButton
              type="submit"
              variant={closing ? "primary" : "success"}
              disabled={isResolving || !feedback.trim()}
              icon={isResolving || closing ? null : <CheckCircle2 size={15} />}
              className="h-9 type-xs rounded-full disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isResolving ? "Saving…" : closing ? "Close issue" : "Mark fixed"}
            </GlassButton>
          </div>
        </form>
      </GlassModal>
    </div>
  );
}
