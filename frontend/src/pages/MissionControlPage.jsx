// Shows the event dashboard, timeline, and assignments for the active user.
import {
  ArrowRight,
  Check,
  CheckSquare,
  Clock,
  MapPin,
  Square,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  cn,
  formatDisplayTime,
  indiaClock,
  eventTimeline,
  localDateInput,
} from "@/lib/utils";
import { StatusBadge } from "@/components/common/StatusBadge";
import { PriorityBadge } from "@/components/common/PriorityBadge";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { useAppStore } from "@/store/useAppStore";
import { PageTitle } from "@/components/ui/PageTitle";
import { getApiBase } from "@/lib/api";
import { STORAGE_KEYS } from "@/constants/storage";

const initialOrganizerDuties = [];
const initialOrganizerTasks = [];

// Converts a persisted duty into the dashboard assignment shape.
function formatDashboardDuty(duty) {
  const assignedToCurrentUser = (duty.assignments || []).some(
    (assignment) =>
      (assignment.orgMember?.userId || assignment.userId) ===
      useAppStore.getState().currentUser?.id,
  );
  if (!assignedToCurrentUser) return null;
  const start = new Date(duty.startAt);
  const end = new Date(duty.endAt);
  const time =
    !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())
      ? `${formatDisplayTime(start)} – ${formatDisplayTime(end)}`
      : "Time not set";
  return {
    ...duty,
    title: duty.title,
    time,
    location: duty.venue?.name || "Venue not set",
  };
}

// Renders the active event command dashboard.
export function MissionControlPage() {
  const activeEvent = useAppStore((state) => state.activeEvent);
  const currentUser = useAppStore((state) => state.currentUser);
  const eventsHydrated = useAppStore((state) => state.eventsHydrated);
  const [duties, setDuties] = useState(initialOrganizerDuties);
  const [tasks, setTasks] = useState(initialOrganizerTasks);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [summary, setSummary] = useState(null);

  const [now, setNow] = useState(new Date());

  // Tick every second to update current time
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!activeEvent?.id || !currentUser?.id) {
      if (eventsHydrated) setTasksLoading(false);
      return;
    }
    setTasksLoading(true);
    const token = localStorage.getItem(STORAGE_KEYS.authToken);
    const apiBase = getApiBase();
    const headers = { Authorization: `Bearer ${token}` };
    let cancelled = false;
    async function loadSummary() {
      try {
        const responses = await Promise.all(
          ["issues", "organizing-teams"].map((name) =>
            fetch(`${apiBase}/events/${activeEvent.id}/${name}`, { headers }),
          ),
        );
        if (responses.some((response) => !response.ok)) throw new Error();
        const [{ issues }, { teams }] = await Promise.all(
          responses.map((response) => response.json()),
        );
        const open = issues.filter((issue) =>
          ["Open", "In_Progress"].includes(issue.status),
        );
        const crew = teams.flatMap((team) => team.members);
        if (!cancelled)
          setSummary({
            open: open.length,
            crew: crew.length,
            joined: crew.filter((member) => member.userId).length,
          });
      } catch {
        if (!cancelled) setSummary(null);
      }
    }
    loadSummary();
    window.addEventListener("focus", loadSummary);
    Promise.all([
      fetch(`${apiBase}/events/${activeEvent.id}/tasks`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
      fetch(`${apiBase}/events/${activeEvent.id}/duties`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    ])
      .then(async ([tasksResponse, dutiesResponse]) => {
        if (!tasksResponse.ok) throw new Error("Failed to load tasks.");
        const [{ tasks: eventTasks = [] }, { duties: eventDuties = [] }] =
          await Promise.all([
            tasksResponse.json(),
            dutiesResponse.ok
              ? dutiesResponse.json()
              : Promise.resolve({ duties: [] }),
          ]);
        setTasks(
          eventTasks
            .filter(
              (task) =>
                task.assignedOrgMember?.userId === currentUser.id ||
                task.additionalMembers?.some(
                  (m) => m.userId === currentUser.id,
                ),
            )
            .map((task) => ({
              ...task,
              completed: task.status === "Completed",
              time: task.dueAt
                ? new Date(task.dueAt).toLocaleDateString("en-IN", {
                    timeZone: "Asia/Kolkata",
                  })
                : "No due date",
              area: task.orgTeam?.name || "Unassigned",
              status:
                task.status === "In_Progress" ? "In Progress" : task.status,
            })),
        );
        setDuties(eventDuties.map(formatDashboardDuty).filter(Boolean));
      })
      .catch(() => {
        setTasks([]);
        setDuties([]);
      })
      .finally(() => setTasksLoading(false));
    return () => {
      cancelled = true;
      window.removeEventListener("focus", loadSummary);
    };
  }, [activeEvent?.id, currentUser?.id, eventsHydrated]);

  const {
    stages: evaluatedStages,
    liveStage,
    progressPercent,
    upcomingStage,
    completedCount,
    complete: eventIsComplete,
    upcoming: eventIsUpcoming,
    secondsRemaining,
  } = useMemo(() => eventTimeline(activeEvent, now), [activeEvent, now]);

  const formatCountdown = (totalSeconds) => {
    if (totalSeconds <= 0) return "00:00:00";
    if (totalSeconds >= 86400)
      return `${Math.floor(totalSeconds / 86400)}d ${Math.floor(totalSeconds / 3600) % 24}h ${Math.floor(totalSeconds / 60) % 60}m`;
    const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
    const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(
      2,
      "0",
    );
    const seconds = String(totalSeconds % 60).padStart(2, "0");
    return `${hours}:${minutes}:${seconds}`;
  };

  const toggleTask = async (taskId) => {
    const task = tasks.find((item) => item.id === taskId);
    if (!task) return;
    const nextStatus =
      task.status === "Completed" ? "In Progress" : "Completed";
    const token = localStorage.getItem(STORAGE_KEYS.authToken);
    try {
      const response = await fetch(`${getApiBase()}/tasks/${taskId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Failed to update task status.");
      const updated = data.task;
      setTasks((prev) =>
        prev.map((item) =>
          item.id === taskId
            ? {
                ...item,
                ...updated,
                completed: updated.status === "Completed",
                status:
                  updated.status === "In_Progress"
                    ? "In Progress"
                    : updated.status,
                area: updated.orgTeam?.name || item.area,
              }
            : item,
        ),
      );
    } catch (error) {
      console.error(error);
    }
  };

  const days = new Map();
  for (const stage of evaluatedStages) {
    const day = localDateInput(new Date(stage.startAt));
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(stage);
  }
  const completedTasks = tasks.filter((task) => task.completed).length;
  const metrics = [
    [
      eventIsComplete ? "My completed tasks" : "My pending tasks",
      tasksLoading
        ? "…"
        : eventIsComplete
          ? completedTasks
          : tasks.length - completedTasks,
      eventIsComplete ? "/tasks?mine=completed" : "/tasks?mine=pending",
    ],
    [
      eventIsComplete ? "My shifts" : "My upcoming shifts",
      tasksLoading
        ? "…"
        : eventIsComplete
          ? duties.length
          : duties.filter((d) => new Date(d.startAt) > now).length,
      eventIsComplete ? "/duties?mine=all" : "/duties?mine=upcoming",
    ],
    ["Unresolved issues", summary?.open ?? "—", "/issues"],
  ];
  return (
    <div className="space-y-5 w-full max-w-[1360px] mx-auto pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle>
          Good{" "}
          {indiaClock(now) < "12:00"
            ? "morning"
            : indiaClock(now) < "17:00"
              ? "afternoon"
              : "evening"}
          {currentUser?.name ? `, ${currentUser.name.split(" ")[0]}` : ""}
        </PageTitle>
        {eventIsUpcoming && summary && (
          <Link
            to="/teams"
            className="type-xs text-token-accent weight-semibold"
          >
            {summary.joined} of {summary.crew} crew joined →
          </Link>
        )}
        {eventIsComplete && (
          <div className="flex gap-3 text-token-accent type-xs">
            <Link to="/participants">Attendance report →</Link>
            <Link to="/tasks">Task report →</Link>
          </div>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {metrics.map(([label, value, path]) => (
          <Link
            key={path}
            to={path}
            className="rounded-2xl surface-card-token border border-token hover:border-token-accent p-4"
          >
            <span className="flex items-center justify-between type-xs text-token-secondary weight-semibold">
              {label}
              <ArrowRight size={14} />
            </span>
            <strong className="block mt-1 type-2xl text-token-primary">
              {value}
            </strong>
          </Link>
        ))}
      </div>
      {/* Hero Surface */}
      <section
        aria-label="Current event status"
        className="rounded-3xl surface-card-token border border-token p-4 md:p-6 space-y-5 shadow-token-soft relative overflow-hidden"
      >
        {/* Top Split: Left Event Info & Right Next Stage / Countdown */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          {/* Left Zone: Active Stage Details */}
          <div className="min-w-0 space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-3">
              <span className="truncate max-w-full type-xs weight-extrabold text-token-accent accent-surface-token px-3 py-1 rounded-full uppercase tracking-wider">
                {activeEvent?.name || "No Event Selected"} •{" "}
                {activeEvent?.type || "Event"}
              </span>
              {eventIsComplete ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-token-success/10 border border-token-success/25 px-3 py-1 type-xs weight-extrabold text-token-success">
                  <Check size={13} strokeWidth={3} /> COMPLETED
                </span>
              ) : (
                liveStage && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-token-success/10 border border-token-success/25 px-3 py-1 type-xs weight-extrabold text-token-success">
                    <span className="h-2 w-2 rounded-full bg-token-success animate-pulse" />
                    LIVE STAGE
                  </span>
                )
              )}
            </div>

            <div>
              <h2 className="type-2xl md:type-3xl weight-extrabold text-token-primary tracking-tight">
                {eventIsComplete
                  ? "Event Completed"
                  : liveStage
                    ? liveStage.title
                    : eventIsUpcoming
                      ? "Upcoming Event"
                      : upcomingStage
                        ? "Between Stages"
                        : "Event In Progress"}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-3 type-sm weight-semibold text-token-secondary">
                {(liveStage?.location ||
                  activeEvent?.location ||
                  activeEvent?.primaryLocation) && (
                  <span className="inline-flex items-center gap-1.5 field-token px-3 py-1 rounded-full type-xs weight-bold text-token-primary">
                    <MapPin size={14} className="text-token-accent" />
                    <span>
                      {liveStage?.location ||
                        activeEvent?.location ||
                        activeEvent?.primaryLocation}
                    </span>
                  </span>
                )}
                {activeEvent?.duration && !eventIsComplete && (
                  <span className="inline-flex items-center gap-1.5 accent-surface-token px-3 py-1 rounded-full type-xs weight-bold text-token-accent font-mono">
                    <Clock size={14} /> {activeEvent.duration} (
                    {activeEvent.startTime || "09:00"} –{" "}
                    {activeEvent.endTime || "21:00"} IST)
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right Zone: Next Stage & Live Countdown Timer */}
          <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end justify-between gap-4 shrink-0 pt-4 lg:pt-0 border-t lg:border-t-0 border-subtle-token">
            <div className="text-left lg:text-right rounded-2xl surface-token border border-subtle-token p-3.5 w-full sm:w-auto lg:w-56">
              <span className="type-10 weight-bold uppercase tracking-wider text-token-muted block">
                {eventIsComplete
                  ? "EVENT STATUS"
                  : upcomingStage
                    ? "UPCOMING STAGE"
                    : "EVENT STATUS"}
              </span>
              <span className="type-sm weight-extrabold text-token-primary block mt-0.5 truncate">
                {eventIsComplete
                  ? "Completed"
                  : upcomingStage?.title ||
                    (eventIsUpcoming ? "Upcoming" : "No Upcoming Stages")}
              </span>
              {(eventIsComplete || secondsRemaining > 0) && (
                <div className="mt-2 pt-2 border-t border-subtle-token flex items-center justify-between">
                  <span className="type-11 weight-semibold text-token-muted">
                    {eventIsComplete ? "Timeline" : "Starts in"}
                  </span>
                  <span className="type-base font-mono weight-extrabold text-token-accent">
                    {eventIsComplete
                      ? "100% complete"
                      : formatCountdown(secondsRemaining)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Zone: Run of Show Progress Rail */}
        <div className="pt-5 border-t border-subtle-token space-y-4">
          <div className="flex items-center justify-between type-xs weight-semibold">
            <span className="text-token-primary weight-bold uppercase tracking-wider type-xs">
              Run of Show Progress
            </span>
            <span className="text-token-secondary type-xs weight-medium">
              {completedCount} of {evaluatedStages.length} completed ·{" "}
              {progressPercent}% through event schedule
            </span>
          </div>

          <progress
            className="w-full h-2 accent-blue-600"
            aria-label="Schedule progress"
            max="100"
            value={progressPercent}
          />
          {[...days.entries()].map(([day, stages], index) => (
            <div key={day}>
              <h3 className="type-xs weight-bold text-token-secondary mb-2">
                Day {index + 1} ·{" "}
                {new Date(day).toLocaleDateString("en-IN", {
                  timeZone: "Asia/Kolkata",
                  day: "numeric",
                  month: "short",
                })}
              </h3>
              <div className="flex gap-2 overflow-x-auto pb-1 snap-x">
                {stages.map((stage) => (
                  <Link
                    to="/run-of-show"
                    key={stage.id}
                    className={cn(
                      "min-w-44 flex-1 snap-start rounded-xl px-3 py-2 border",
                      stage.status === "LIVE"
                        ? "border-token-accent accent-surface-token"
                        : "border-subtle-token surface-token",
                    )}
                  >
                    <span className="block type-xs weight-bold text-token-primary">
                      {stage.title}
                    </span>
                    <span className="block type-11 text-token-secondary">
                      {formatDisplayTime(new Date(stage.startAt))} –{" "}
                      {formatDisplayTime(new Date(stage.endAt))}
                    </span>
                    <span
                      className={cn(
                        "type-10 weight-bold",
                        stage.status === "Completed"
                          ? "text-token-success"
                          : stage.status === "LIVE"
                            ? "text-token-accent"
                            : "text-token-muted",
                      )}
                    >
                      {stage.status}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
          {!days.size && (
            <Link to="/run-of-show" className="type-sm text-token-accent">
              View schedule →
            </Link>
          )}
        </div>
      </section>

      {/* Two-Column Layout: Your Duties (58%) & Your Tasks (42%) */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Your Duties (58% width - 7 cols) */}
        <section
          className="lg:col-span-7 space-y-4"
          aria-label="Personal organizer duties"
        >
          <div className="flex items-center justify-between">
            <h3 className="type-20 weight-bold text-token-primary">
              <Link to="/duties?mine=all">Your Duties</Link>
            </h3>
            <Link
              to="/duties?mine=all"
              className="type-xs weight-semibold text-token-accent inline-flex items-center gap-1"
            >
              View all <ArrowRight size={13} />
            </Link>
          </div>

          <div className="rounded-3xl surface-card-token border border-token p-3 shadow-token-card">
            {duties.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="type-sm weight-bold text-token-primary">
                  No duties assigned
                </p>
                <p className="type-xs text-token-muted">
                  You currently have no shift duties assigned for this event.
                </p>
              </div>
            ) : (
              duties.map((duty) => (
                <div
                  key={duty.id}
                  className="group flex items-start gap-3.5 py-3.5 px-3 rounded-2xl transition-colors duration-150 hover-surface-token "
                >
                  {/* Duty Details */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={cn(
                          "type-sm weight-bold text-token-primary dark:text-token-inverse leading-snug truncate",
                        )}
                      >
                        {duty.title}
                      </p>
                    </div>

                    <div className="flex items-center justify-between type-xs weight-medium text-token-secondary pt-0.5">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1 font-mono type-11 weight-bold text-token-accent">
                          <Clock size={12} className="text-token-accent" />
                          {duty.time}
                        </span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1 text-secondary">
                          <MapPin size={12} />
                          <span className="text-secondary weight-medium">
                            {duty.location}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Your Tasks (42% width - 5 cols) */}
        <section
          className="lg:col-span-5 space-y-4"
          aria-label="Personal organizer tasks"
        >
          <div className="flex items-center justify-between">
            <h3 className="type-20 weight-bold text-token-primary">
              <Link to="/tasks?mine=all">Your Tasks</Link>
            </h3>
            <Link
              to="/tasks?mine=all"
              className="type-xs weight-semibold text-token-accent hover:text-token-accent-dark transition-colors inline-flex items-center gap-1"
            >
              View all <ArrowRight size={13} />
            </Link>
          </div>

          <div className="rounded-3xl surface-card-token border border-token p-3 shadow-token-card">
            {tasksLoading ? (
              <div className="space-y-3 p-5">
                <LoadingSkeleton className="h-10" />
                <LoadingSkeleton className="h-10" />
              </div>
            ) : tasks.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="type-sm weight-bold text-token-primary">
                  No tasks assigned
                </p>
                <p className="type-xs text-token-muted">
                  You currently have no tasks assigned for this event.
                </p>
              </div>
            ) : (
              [...tasks]
                .sort(
                  (left, right) =>
                    Number(left.completed) - Number(right.completed),
                )
                .map((task) => (
                  <div
                    key={task.id}
                    className={cn(
                      "flex items-center gap-3 py-3.5 px-3 rounded-xl transition-colors duration-150",
                      task.completed ? "opacity-75" : "hover-surface-token ",
                    )}
                  >
                    <button
                      type="button"
                      aria-label={`Toggle ${task.title}`}
                      onClick={() => toggleTask(task.id)}
                      role="checkbox"
                      aria-checked={task.completed}
                      className="grid h-9 w-9 -mx-2 place-items-center shrink-0 rounded-lg cursor-pointer text-token-muted hover:text-token-primary hover:field-token transition-colors"
                    >
                      {task.completed ? (
                        <CheckSquare size={17} className="text-token-success" />
                      ) : (
                        <Square size={17} />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={cn(
                            "type-xs weight-semibold text-token-primary dark:text-token-inverse leading-snug truncate",
                          )}
                        >
                          {task.title}
                        </p>
                      </div>
                      <div className="mt-1 flex items-center justify-between type-11 weight-medium text-token-muted">
                        <span>{task.time}</span>
                        <StatusBadge status={task.status} />
                        <PriorityBadge priority={task.priority} />
                      </div>
                    </div>
                  </div>
                ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
