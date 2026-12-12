import { MemberNames } from "@/components/common/MemberName";
import { apiFetch } from "@/lib/api";
import { AssigneeStack } from "@/components/common/AssigneeStack";
import { notify } from "@/lib/notify";
import { localDateInput } from "@/lib/utils";
import { AssigneePicker } from "@/components/common/AssigneePicker";
// Purpose: TasksPage implements this source module.
import { AnimatePresence, motion } from "framer-motion";
import {
  Archive,
  Check,
  ChevronDown,
  Copy,
  Download,
  Kanban,
  LayoutList,
  Plus,
  Save,
  Search,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { StatusBadge } from "@/components/common/StatusBadge";
import { PriorityBadge } from "@/components/common/PriorityBadge";
import { GlassButton } from "@/components/glass/GlassButton";
import { GlassModal } from "@/components/glass/GlassModal";
import { PageTitle } from "@/components/ui/PageTitle";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { cn, isEventComplete } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";

const statuses = ["All Statuses", "Todo", "In Progress", "Completed"];
import { getApiBase } from "@/lib/api";
const API_BASE = getApiBase();

// Normalizes a persisted task for display.
function formatTask(task) {
  const assigned = [
    task.assignedOrgMember,
    ...(task.additionalMembers || []),
  ].filter(Boolean);
  const member = assigned[0];
  const team = task.orgTeam;
  const name = assigned.map((m) => m.name).join(", ") || "Unassigned";
  return {
    ...task,
    assigned,
    assignedOrgMemberIds: assigned.map((m) => m.id),
    status: task.status === "In_Progress" ? "In Progress" : task.status,
    department: team?.name || "Unassigned",
    assignee: {
      name,
      initials: name
        .split(" ")
        .map((part) => part[0])
        .join("")
        .slice(0, 2)
        .toUpperCase(),
      avatar: member?.user?.avatarUrl,
      email: member?.user?.email,
      phone: assigned
        .map((m) => m.phone || m.user?.phone)
        .filter(Boolean)
        .join(", "),
    },
    activity: [],
    checklist: [],
    attachments: [],
    notes: "",
    lastUpdatedAt: task.updatedAt,
    lastUpdatedBy: task.lastUpdatedByName || "Unknown",
  };
}

// Converts a date value into an input-compatible date string.
function dateInputValue(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : localDateInput(date);
}

// Renders a labeled select control for filtering records.
function SelectFilter({ value, onChange, options, label, pending }) {
  return (
    <label className="filter-chip flex h-9 shrink-0 items-center rounded-full field-token border border-token pl-3 type-xs weight-semibold text-token-secondary">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="cursor-pointer bg-transparent type-xs weight-semibold text-token-primary outline-none"
      >
        {options.map((option) => (
          <option
            data-registration={pending?.has(option) ? "pending" : undefined}
            key={option}
            value={option}
            className="surface-card-token text-token-primary"
          >
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

// Renders task details and update controls in a side drawer.
function TaskDrawer({
  task: initialTask,
  onClose,
  onUpdateTask,
  onMemberAdded,
  teams,
  members,
  isLead,
  readOnly = false,
}) {
  const [addingSelf, setAddingSelf] = useState(false);
  const [draftTask, setDraftTask] = useState(null);
  useEffect(
    () => setDraftTask(null),
    [initialTask?.id, initialTask?.updatedAt],
  );
  const task = draftTask || initialTask;
  if (!task) return null;

  const handleStatusChange = (newStatus) => {
    setDraftTask({
      ...task,
      status: newStatus,
      completedToday: newStatus === "Completed",
      activity: [
        {
          id: `act-${Date.now()}`,
          user: "Aman Goel",
          action: `changed status to ${newStatus}`,
          timestamp: "Just now",
        },
        ...task.activity,
      ],
    });
  };

  return (
    <AnimatePresence>
      <motion.div
        data-drawer-backdrop=""
        className="fixed inset-0 z-40 bg-token-black/20 backdrop-blur-[2px]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.aside
        className="fixed bottom-2 right-4 top-2 z-50 flex max-h-[calc(100vh-1rem)] w-[min(560px,calc(100vw-32px))] min-h-0 flex-col overflow-hidden rounded-3xl surface-card-token border border-token p-6 shadow-xl text-token-primary"
        initial={{ x: 580, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 580, opacity: 0 }}
        transition={{ type: "spring", stiffness: 320, damping: 30 }}
      >
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-4 border-b border-subtle-token pb-4">
          <div>
            <h2 className="type-xl weight-bold text-token-primary">
              {task.title}
            </h2>
          </div>
          <button
            className="flex h-9 w-9 min-h-0 items-center justify-center rounded-full field-token text-token-secondary hover:hover-token hover:text-token-primary"
            onClick={onClose}
            aria-label="Close task drawer"
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto py-5 space-y-6 -mx-1.5 px-1.5">
          {/* Status & Team Matrix */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl surface-token p-3 border border-subtle-token">
              <p className="type-11 weight-semibold text-token-muted">Status</p>
              <select
                value={task.status}
                onChange={(e) => handleStatusChange(e.target.value)}
                disabled={readOnly}
                className="mt-1 w-full bg-transparent type-xs weight-bold text-token-primary outline-none cursor-pointer"
              >
                {statuses.slice(1).map((s) => (
                  <option
                    key={s}
                    value={s}
                    className="surface-card-token text-token-primary"
                  >
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="rounded-2xl surface-token p-3 border border-subtle-token">
              <p className="type-11 weight-semibold text-token-muted">
                Department / Team
              </p>
              <p className="mt-1 type-xs weight-bold text-token-primary truncate">
                {task.department}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="rounded-2xl surface-token p-3 border border-subtle-token">
              <span className="type-11 weight-semibold text-token-muted">
                Severity / Priority
              </span>
              <select
                value={task.priority || "Medium"}
                onChange={(event) =>
                  setDraftTask({ ...task, priority: event.target.value })
                }
                className="mt-1 w-full bg-transparent type-xs weight-bold text-token-primary outline-none"
                disabled={readOnly || !isLead}
              >
                {["Critical", "High", "Medium", "Low"].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label className="rounded-2xl surface-token p-3 border border-subtle-token">
              <span className="type-11 weight-semibold text-token-muted">
                Due date
              </span>
              <input
                type="date"
                value={dateInputValue(task.dueAt)}
                onChange={(event) =>
                  setDraftTask({ ...task, dueAt: event.target.value || null })
                }
                className="mt-1 w-full bg-transparent type-xs weight-bold text-token-primary outline-none"
                disabled={readOnly || !isLead}
              />
            </label>
          </div>

          {/* Assignee Box */}
          <div className="flex items-center gap-3 rounded-2xl surface-token p-3.5 border border-subtle-token">
            <UserAvatar
              member={task.assigned[0]}
              initials={task.assignee.initials}
              image={task.assignee.avatar}
              className="h-9 w-9 type-xs accent-surface-token text-token-accent"
            />
            <div className="min-w-0 flex-1">
              <p className="type-11 weight-semibold text-token-muted">
                Assigned members
              </p>
              <p className="type-sm weight-bold text-token-primary truncate">
                {task.assigned.length ? (
                  <MemberNames people={task.assigned} />
                ) : (
                  "Unassigned"
                )}
              </p>
            </div>
            <span className="type-xs weight-bold text-token-accent font-mono">
              {task.assignee.phone}
            </span>
          </div>

          {isLead && !readOnly && (
            <div className="rounded-2xl surface-token p-3">
              <AssigneePicker
                busy={addingSelf}
                setBusy={setAddingSelf}
                key={task.id}
                members={members}
                value={task.assignedOrgMemberIds}
                onMemberAdded={onMemberAdded}
                onChange={(ids, added) => {
                  const selected = ids
                    .map((id) => [added, ...members].find((m) => m?.id === id))
                    .filter(Boolean);
                  setDraftTask({
                    ...task,
                    assignedOrgMemberIds: ids,
                    assigned: selected,
                    department: selected[0]?.teamName || "Unassigned",
                    assignee: {
                      name:
                        selected.map((m) => m.name).join(", ") || "Unassigned",
                      phone: selected
                        .map((m) => m.phone)
                        .filter(Boolean)
                        .join(", "),
                      initials: selected[0]?.name.slice(0, 2) || "U",
                    },
                  });
                }}
              />
            </div>
          )}

          {/* Task Description */}
          <div>
            <h3 className="type-xs weight-bold uppercase tracking-wider text-token-muted">
              Description
            </h3>
            {isLead && !readOnly ? (
              <textarea
                aria-label="Task description"
                rows={4}
                value={task.description || ""}
                onChange={(event) =>
                  setDraftTask({ ...task, description: event.target.value })
                }
                placeholder="Add instructions for the team"
                className="mt-2 w-full resize-y rounded-xl field-token border border-token p-3 type-sm text-token-primary"
              />
            ) : (
              <p className="mt-2 whitespace-pre-wrap type-sm text-token-secondary">
                {task.description || "No description"}
              </p>
            )}
          </div>

          <div className="border-t border-subtle-token pt-4 type-xs text-token-muted">
            Last updated by{" "}
            <span className="weight-bold text-token-secondary">
              {task.lastUpdatedBy}
            </span>{" "}
            at{" "}
            {task.lastUpdatedAt
              ? new Date(task.lastUpdatedAt).toLocaleString()
              : "—"}
          </div>
        </div>

        {/* Save changes footer */}
        {!readOnly && (
          <div className="shrink-0 border-t border-subtle-token pt-4 flex items-center gap-3">
            <GlassButton
              variant="primary"
              className="flex-1 h-9 type-xs justify-center rounded-full"
              icon={<Save size={15} />}
              disabled={addingSelf}
              onClick={async () => {
                if (await onUpdateTask(task)) onClose();
              }}
            >
              Save Changes
            </GlassButton>
          </div>
        )}
      </motion.aside>
    </AnimatePresence>
  );
}

// Renders the task creation form.
function NewTaskModal({
  open,
  onClose,
  onCreateTask,
  teams,
  members,
  onMemberAdded,
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [department, setDepartment] = useState(teams[0]?.id || "");
  const [addingSelf, setAddingSelf] = useState(false);
  const [assignedIds, setAssignedIds] = useState([]);
  const [priority, setPriority] = useState("Medium");
  const [dueAt, setDueAt] = useState("");
  const [validationError, setValidationError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (addingSelf) return;
    if (!title.trim()) {
      setValidationError("Task title is required.");
      return;
    }
    setValidationError("");

    const selectedMember = members.find(
      (member) => member.id === assignedIds[0],
    );
    const saved = await onCreateTask({
      title: title.trim(),
      description: description.trim(),
      orgTeamId: selectedMember?.orgTeamId || null,
      assignedOrgMemberIds: assignedIds,
      priority,
      dueAt: dueAt || null,
    });
    if (!saved) {
      setValidationError("Could not save this task. Please retry.");
      return;
    }
    setTitle("");
    setDescription("");
    setAssignedIds([]);
    setPriority("Medium");
    setDueAt("");
    onClose();
  };

  return (
    <GlassModal
      open={open}
      className="w-[min(540px,calc(100vw-32px))] max-w-none surface-card-token border border-token rounded-3xl p-6 text-token-primary"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="type-xl weight-bold text-token-primary">
            Create Operational Task
          </h2>
          <p className="mt-1 type-xs weight-medium text-token-secondary">
            Assign a new duty allocation for team execution.
          </p>
        </div>

        <button
          className="flex h-8 w-8 min-h-0 items-center justify-center rounded-full field-token text-token-secondary hover:hover-token hover:text-token-primary"
          onClick={onClose}
          aria-label="Close new task modal"
        >
          <X size={16} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label className="type-xs weight-semibold text-token-muted">
            Task Title
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Setup VIP Lounge & Stage Monitors"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 h-10 w-full rounded-full field-token border border-token px-4 type-xs weight-semibold text-token-primary outline-none placeholder:text-token-muted"
          />
        </div>

        <div>
          <label className="type-xs weight-semibold text-token-muted">
            Description
          </label>
          <textarea
            rows={3}
            placeholder="Task scope details, location and deliverables..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 w-full rounded-2xl field-token border border-token p-3.5 type-xs weight-medium text-token-primary outline-none placeholder:text-token-muted"
          />
        </div>

        {validationError && (
          <p className="type-xs weight-semibold text-token-danger" role="alert">
            {validationError}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="type-xs weight-semibold text-token-muted">
              Severity / Priority
            </label>
            <select
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
              className="mt-1 h-9 w-full rounded-full field-token px-3 type-xs weight-semibold text-token-primary outline-none"
            >
              <option>Critical</option>
              <option>High</option>
              <option>Medium</option>
              <option>Low</option>
            </select>
          </div>
          <div>
            <label className="type-xs weight-semibold text-token-muted">
              Due date
            </label>
            <input
              type="date"
              value={dueAt}
              onChange={(event) => setDueAt(event.target.value)}
              className="mt-1 h-9 w-full rounded-full field-token px-3 type-xs weight-semibold text-token-primary outline-none"
            />
          </div>
        </div>

        {open && (
          <AssigneePicker
            busy={addingSelf}
            setBusy={setAddingSelf}
            members={members}
            value={assignedIds}
            onMemberAdded={onMemberAdded}
            onChange={setAssignedIds}
          />
        )}

        <div className="mt-6 flex justify-end gap-3 pt-2">
          <GlassButton
            type="button"
            onClick={onClose}
            className="h-9 type-xs rounded-full"
          >
            Cancel
          </GlassButton>
          <GlassButton
            type="submit"
            disabled={addingSelf}
            variant="primary"
            icon={<Plus size={15} />}
            className="h-9 type-xs rounded-full"
          >
            Create Task
          </GlassButton>
        </div>
      </form>
    </GlassModal>
  );
}

// Renders task management for the active event.
export function TasksPage() {
  const [tasksList, setTasksList] = useState([]);
  const [teamsList, setTeamsList] = useState([]);
  const [membersList, setMembersList] = useState([]);
  const [search, setSearch] = useState("");
  const today = localDateInput();
  const [view, setView] = useState("list");
  const [selectedTask, setSelectedTask] = useState(null);
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const mine = searchParams.get("mine");
  const status =
    searchParams.get("status") ||
    (mine === "pending"
      ? "Pending"
      : mine === "completed"
        ? "Completed"
        : "All Statuses");
  const assignee =
    searchParams.get("assignee") || (mine ? "Assigned to me" : "All Assignees");
  const quick =
    searchParams.get("quick") ||
    (assignee === "Assigned to me"
      ? "My tasks"
      : assignee === "Unassigned"
        ? "Unassigned"
        : "All");
  const updateFilters = (changes) => {
    const next = new URLSearchParams(searchParams);
    next.delete("mine");
    for (const [key, value] of Object.entries({
      status,
      assignee,
      ...changes,
    })) {
      if (
        !value ||
        ["All Statuses", "All Assignees", "All Teams", "All"].includes(value)
      )
        next.delete(key);
      else next.set(key, value);
    }
    setSearchParams(next);
  };
  const setStatus = (value) =>
    updateFilters({
      status: typeof value === "function" ? value(status) : value,
    });
  const setAssignee = (value) =>
    updateFilters({ assignee: value, quick: null });
  const setQuick = (value) =>
    updateFilters({
      quick: ["Overdue", "Due today"].includes(value) ? value : null,
      assignee:
        value === "My tasks"
          ? "Assigned to me"
          : value === "Unassigned"
            ? "Unassigned"
            : "All Assignees",
      status: value === "All" ? "All Statuses" : status,
    });

  const role = useAppStore((state) => state.role);
  const currentUser = useAppStore((state) => state.currentUser);
  const activeEvent = useAppStore((state) => state.activeEvent);
  const eventsHydrated = useAppStore((state) => state.eventsHydrated);
  const isLead = role === "lead";
  const eventIsComplete = isEventComplete(activeEvent, new Date());

  useEffect(() => {
    if (!activeEvent?.id) {
      if (eventsHydrated) setLoading(false);
      return;
    }

    setLoading(true);
    Promise.all([
      apiFetch(`${API_BASE}/events/${activeEvent.id}/tasks`).then((res) =>
        res.ok
          ? res.json()
          : Promise.reject(new Error("Failed to fetch tasks.")),
      ),
      apiFetch(`${API_BASE}/events/${activeEvent.id}/organizing-teams`).then(
        (res) =>
          res.ok
            ? res.json()
            : Promise.reject(new Error("Failed to fetch organizing teams.")),
      ),
    ])
      .then(([taskData, teamData]) => {
        setTasksList((taskData.tasks || []).map(formatTask));
        const teams = teamData.teams || [];
        setTeamsList(teams);
        setMembersList(
          teams.flatMap((team) =>
            team.members.map((member) => ({
              ...member,
              orgTeamId: team.id,
              teamName: team.name,
            })),
          ),
        );
      })
      .catch((fetchError) => setError(fetchError.message))
      .finally(() => setLoading(false));
  }, [activeEvent?.id, eventsHydrated]);

  const addOrganizer = (profile) => {
    setMembersList((list) => [
      ...list.filter((m) => m.id !== profile.id),
      profile,
    ]);
    setTeamsList((list) =>
      list.some((team) => team.id === profile.orgTeamId)
        ? list
        : [...list, profile.orgTeam],
    );
  };

  const teamOptions = useMemo(
    () => ["All Teams", ...teamsList.map((team) => team.name)],
    [teamsList],
  );

  const teamSlug = searchParams.get("team");
  const department =
    searchParams.get("department") ||
    teamsList.find(
      (item) =>
        item.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") === teamSlug,
    )?.name ||
    "All Teams";
  const setDepartment = (value) =>
    updateFilters({ team: null, department: value });

  const assigneeOptions = useMemo(() => {
    return [
      "All Assignees",
      "Assigned to me",
      "Unassigned",
      ...Array.from(
        new Set(
          tasksList
            .flatMap((t) => t.assigned.map((m) => m.name))
            .filter(Boolean),
        ),
      ),
    ];
  }, [tasksList]);

  // Base visible tasks for this user/role before status filter
  const baseVisibleTasks = useMemo(() => {
    const query = search.trim().toLowerCase();
    return tasksList.filter((task) => {
      // Members only see tasks assigned to their linked organization member record.
      if (
        (!isLead || assignee === "Assigned to me") &&
        (!currentUser?.id ||
          !task.assigned.some((m) => m.userId === currentUser.id))
      )
        return false;
      if (assignee === "Unassigned" && task.assigned.length) return false;
      if (
        quick === "Overdue" &&
        (!task.dueAt ||
          task.status === "Completed" ||
          dateInputValue(task.dueAt) >= today)
      )
        return false;
      if (quick === "Due today" && dateInputValue(task.dueAt) !== today)
        return false;
      const matchesSearch =
        !query ||
        task.title.toLowerCase().includes(query) ||
        task.department.toLowerCase().includes(query) ||
        task.assignee.name.toLowerCase().includes(query);

      return (
        matchesSearch &&
        (department === "All Teams" ||
          task.department === department ||
          task.assigned.some((m) => m.orgTeam?.name === department)) &&
        (["All Assignees", "Assigned to me", "Unassigned"].includes(assignee) ||
          task.assigned.some((m) => m.name === assignee))
      );
    });
  }, [
    quick,
    today,
    assignee,
    currentUser?.id,
    department,
    isLead,
    search,
    tasksList,
  ]);

  const taskCounts = useMemo(() => {
    return {
      total: baseVisibleTasks.length,
      inProgress: baseVisibleTasks.filter((t) => t.status === "In Progress")
        .length,
      todo: baseVisibleTasks.filter((t) => t.status === "Todo").length,
      completed: baseVisibleTasks.filter((t) => t.status === "Completed")
        .length,
    };
  }, [baseVisibleTasks]);

  const filteredTasks = useMemo(() => {
    return baseVisibleTasks
      .filter((task) =>
        status === "Pending"
          ? task.status !== "Completed"
          : status === "All Statuses" || task.status === status,
      )
      .sort((a, b) => {
        // Completed tasks grouped at the bottom
        if (a.status === "Completed" && b.status !== "Completed") return 1;
        if (a.status !== "Completed" && b.status === "Completed") return -1;
        return 0;
      });
  }, [baseVisibleTasks, status]);

  const handleToggleComplete = (e, taskId) => {
    e.stopPropagation();
    const task = tasksList.find((item) => item.id === taskId);
    if (!task) return;
    const nextStatus =
      task.status === "Completed" ? "In Progress" : "Completed";
    handleUpdateTask({
      ...task,
      status: nextStatus,
      completedToday: nextStatus === "Completed",
    });
  };

  const handleUpdateTask = async (updatedTask) => {
    if (eventIsComplete) return;
    const existingTask = tasksList.find((task) => task.id === updatedTask.id);
    const headers = {
      "Content-Type": "application/json",
    };
    const patch = {};
    if (updatedTask.status !== existingTask.status)
      patch.status = updatedTask.status;
    if (isLead) {
      for (const field of [
        "description",
        "priority",
        "dueAt",
        "assignedOrgMemberIds",
      ]) {
        if (updatedTask[field] !== existingTask[field])
          patch[field] = updatedTask[field];
      }
    }
    if (!Object.keys(patch).length) return true;
    try {
      const res = await apiFetch(
        `${API_BASE}/tasks/${updatedTask.id}${isLead ? "" : "/status"}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify(patch),
        },
      );
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Could not save task.");
      const next = formatTask(result.task);
      setTasksList((list) =>
        list.map((item) => (item.id === next.id ? next : item)),
      );
      notify("Task updated");
      return true;
    } catch (error) {
      notify(error.message, true);
      return false;
    }
  };

  const handleCreateTask = async (newTask) => {
    if (!activeEvent?.id || eventIsComplete) return;
    const res = await apiFetch(`${API_BASE}/events/${activeEvent.id}/tasks`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(newTask),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to create task.");
      return;
    }
    setTasksList((prev) => [formatTask(data.task), ...prev]);
    notify("Task created");
    setNewTaskOpen(false);
    return true;
  };

  // Purpose: download the current event task register for reporting and handoff.
  const handleExport = async () => {
    if (!activeEvent?.id) return;
    const response = await apiFetch(
      `${API_BASE}/events/${activeEvent.id}/tasks/export`,
      {},
    );
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      setError(data.error || "Failed to export tasks.");
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${activeEvent.name || "event"}-tasks.xlsx`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8 w-full max-w-[1360px] mx-auto pb-16 pt-1">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <PageTitle>Tasks</PageTitle>
          <p className="mt-1 type-sm text-token-secondary weight-medium">
            Assign, monitor and complete operational work.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {isLead && !eventIsComplete && (
            <GlassButton
              variant="primary"
              icon={<Plus size={16} strokeWidth={2} />}
              onClick={() => setNewTaskOpen(true)}
              className="rounded-full"
            >
              New Task
            </GlassButton>
          )}
          <GlassButton
            variant="secondary"
            icon={<Download size={16} strokeWidth={2} />}
            className="rounded-full"
            onClick={handleExport}
          >
            Export
          </GlassButton>
        </div>
      </div>

      {/* Onboarding-style Task Metric Overview Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => setStatus("All Statuses")}
          className={cn(
            "text-left rounded-3xl surface-card-token border p-4 shadow-token-card transition-all cursor-pointer hover:border-token-accent/40",
            status === "All Statuses"
              ? "border-token-accent ring-2 ring-token-accent/20 bg-token-surface-light"
              : "border-token",
          )}
        >
          <p className="type-10 weight-bold uppercase tracking-wider text-token-muted">
            Total Assigned
          </p>
          <p className="mt-1 type-2xl weight-extrabold text-token-primary font-mono">
            {taskCounts.total}
          </p>
          <span className="type-11 weight-medium text-token-secondary">
            Active operational items
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            setStatus((prev) =>
              prev === "In Progress" ? "All Statuses" : "In Progress",
            )
          }
          className={cn(
            "text-left rounded-3xl surface-card-token border p-4 shadow-token-card transition-all cursor-pointer hover:border-token-accent/40",
            status === "In Progress"
              ? "border-token-accent ring-2 ring-token-accent/20 bg-token-accent-light"
              : "border-token",
          )}
        >
          <p className="type-10 weight-bold uppercase tracking-wider text-token-accent">
            In Progress
          </p>
          <p className="mt-1 type-2xl weight-extrabold text-token-accent font-mono">
            {taskCounts.inProgress}
          </p>
          <span className="type-11 weight-medium text-token-secondary">
            Currently being executed
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            setStatus((prev) => (prev === "Todo" ? "All Statuses" : "Todo"))
          }
          className={cn(
            "text-left rounded-3xl surface-card-token border p-4 shadow-token-card transition-all cursor-pointer hover:border-token-warning/40",
            status === "Todo"
              ? "border-token-warning ring-2 ring-token-warning/20 bg-token-warning-light"
              : "border-token",
          )}
        >
          <p className="type-10 weight-bold uppercase tracking-wider text-token-muted">
            Todo
          </p>
          <p className="mt-1 type-2xl weight-extrabold text-token-secondary font-mono">
            {taskCounts.todo}
          </p>
          <span className="type-11 weight-medium text-token-secondary">
            Awaiting execution
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            setStatus((prev) =>
              prev === "Completed" ? "All Statuses" : "Completed",
            )
          }
          className={cn(
            "text-left rounded-3xl surface-card-token border p-4 shadow-token-card transition-all cursor-pointer hover:border-token-success/40",
            status === "Completed"
              ? "border-token-success ring-2 ring-token-success/20 bg-token-success-light"
              : "border-token",
          )}
        >
          <p className="type-10 weight-bold uppercase tracking-wider text-token-success">
            Resolved / Done
          </p>
          <p className="mt-1 type-2xl weight-extrabold text-token-success font-mono">
            {taskCounts.completed}
          </p>
          <span className="type-11 weight-medium text-token-secondary">
            Successfully completed
          </span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(isLead
          ? ["All", "My tasks", "Unassigned", "Overdue", "Due today"]
          : ["All", "My tasks", "Overdue", "Due today"]
        ).map((filter) => (
          <button
            type="button"
            key={filter}
            aria-pressed={
              filter === quick &&
              (filter !== "All" ||
                (assignee === "All Assignees" && status === "All Statuses"))
            }
            onClick={() => setQuick(filter)}
            className={cn(
              "rounded-full px-3 py-2 type-xs weight-semibold",
              quick === filter &&
                (filter !== "All" ||
                  (assignee === "All Assignees" && status === "All Statuses"))
                ? "accent-surface-token text-token-accent"
                : "field-token text-token-secondary",
            )}
          >
            {filter}
          </button>
        ))}
      </div>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
          <div className="flex h-9 min-w-[220px] max-w-sm flex-1 items-center gap-2 rounded-full field-token border border-token px-3.5 type-xs weight-medium text-token-primary focus-within:ring-1 focus-within:ring-token-accent">
            <Search
              size={15}
              strokeWidth={2}
              className="text-token-muted shrink-0"
            />
            <input
              type="text"
              placeholder="Search tasks by title, team, assignee..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-transparent outline-none type-xs weight-medium text-token-primary placeholder:text-token-muted"
              aria-label="Search tasks"
            />
          </div>
          <SelectFilter
            label="Team"
            value={department}
            onChange={setDepartment}
            options={teamOptions}
          />
          <SelectFilter
            label="Status"
            value={status}
            onChange={setStatus}
            options={["All Statuses", "Pending", ...statuses.slice(1)]}
          />
          <SelectFilter
            label="Assigned To"
            value={assignee}
            onChange={setAssignee}
            options={assigneeOptions}
            pending={
              new Set(
                tasksList.flatMap((t) =>
                  t.assigned
                    .filter((m) => m.userId === null)
                    .map((m) => m.name),
                ),
              )
            }
          />
        </div>

        {/* View Toggle */}
        <div className="flex items-center rounded-full field-token border border-token p-1 shrink-0">
          <button
            onClick={() => setView("list")}
            className={cn(
              "flex h-7 items-center gap-1.5 rounded-full px-3.5 type-xs weight-semibold transition-all min-h-0 cursor-pointer",
              view === "list"
                ? "bg-token-accent text-token-inverse weight-bold"
                : "text-token-secondary hover:text-token-primary",
            )}
          >
            <LayoutList size={14} /> List
          </button>
          <button
            onClick={() => setView("board")}
            className={cn(
              "flex h-7 items-center gap-1.5 rounded-full px-3.5 type-xs weight-semibold transition-all min-h-0 cursor-pointer",
              view === "board"
                ? "bg-token-accent text-token-inverse weight-bold"
                : "text-token-secondary hover:text-token-primary",
            )}
          >
            <Kanban size={14} /> Board
          </button>
        </div>
      </div>

      {/* Task Workspace (List / Board) */}
      <div className="overflow-hidden rounded-2xl border border-token surface-card-token min-h-[500px] shadow-token-card">
        {loading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 7 }).map((_, i) => (
              <LoadingSkeleton key={i} className="h-12" />
            ))}
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No tasks yet."
              description="No operational tasks match your filters. Create a new task or adjust your search criteria."
              actionLabel={
                isLead && !eventIsComplete
                  ? "Create your first task"
                  : undefined
              }
              onAction={() => setNewTaskOpen(true)}
            />
          </div>
        ) : view === "list" ? (
          /* List View */
          <div className="overflow-auto max-h-[65vh]">
            <table className="task-records w-full min-w-[800px] table-fixed border-separate border-spacing-0 text-left">
              <thead className="sticky top-0 z-10 surface-token text-token-secondary weight-bold type-xs uppercase border-b border-subtle-token">
                <tr>
                  <th className="w-[6%] px-4 py-3 type-11 tracking-wider text-center">
                    S.No.
                  </th>
                  <th className="w-[20%] px-4 py-3 type-11 tracking-wider">
                    Task Title
                  </th>
                  <th className="w-[20%] px-4 py-3 type-11 tracking-wider">
                    Assigned To
                  </th>
                  <th className="w-[18%] px-4 py-3 type-11 tracking-wider">
                    Team
                  </th>
                  <th className="w-[15%] px-4 py-3 type-11 tracking-wider">
                    Status
                  </th>
                  <th className="w-[12%] px-4 py-3 type-11 tracking-wider">
                    Priority
                  </th>
                  <th className="w-[7%] px-4 py-3 text-right type-11 tracking-wider">
                    Done
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-token-subtle">
                {filteredTasks.map((task, idx) => (
                  <tr
                    key={task.id}
                    className="group cursor-pointer transition-colors hover-surface-token"
                    onClick={() => setSelectedTask(task)}
                  >
                    <td className="px-4 py-3 text-center type-xs font-mono weight-bold text-token-muted">
                      {idx + 1}
                    </td>

                    <td className="px-4 py-3">
                      <p className="type-xs weight-bold text-token-primary transition-colors">
                        {task.title}
                      </p>
                      {task.dueAt &&
                        task.status !== "Completed" &&
                        dateInputValue(task.dueAt) < today && (
                          <span className="type-11 text-token-error weight-bold">
                            Overdue · {dateInputValue(task.dueAt)}
                          </span>
                        )}
                    </td>

                    <td className="px-4 py-3">
                      <span className="type-xs weight-semibold text-token-primary">
                        <AssigneeStack people={task.assigned} />
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <span className="type-xs weight-semibold text-token-secondary">
                        {task.department}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      {eventIsComplete ? (
                        <StatusBadge status={task.status} />
                      ) : (
                        <select
                          aria-label={`Status for ${task.title}`}
                          value={task.status}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            handleUpdateTask({
                              ...task,
                              status: e.target.value,
                            })
                          }
                          className="field-token rounded-full px-2 py-1.5 type-xs w-full"
                        >
                          {statuses.slice(1).map((option) => (
                            <option key={option}>{option}</option>
                          ))}
                        </select>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <PriorityBadge priority={task.priority} />
                    </td>

                    <td className="px-4 py-3 text-right">
                      <button
                        className={cn(
                          "inline-flex h-6 w-6 min-h-0 items-center justify-center rounded-full transition-colors",
                          task.status === "Completed"
                            ? "bg-token-success text-token-inverse"
                            : "field-token text-token-success hover:hover-token",
                        )}
                        onClick={(e) => handleToggleComplete(e, task.id)}
                        disabled={eventIsComplete}
                        aria-label={`Toggle complete ${task.title}`}
                      >
                        <Check size={13} strokeWidth={2.5} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          /* Kanban Board View */
          <div className="p-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3 overflow-x-auto">
            {["Todo", "In Progress", "Completed"].map((columnStatus) => {
              const columnTasks = filteredTasks.filter(
                (t) => t.status === columnStatus,
              );
              return (
                <div
                  key={columnStatus}
                  className="rounded-2xl surface-token border border-subtle-token p-3.5 flex flex-col md:min-h-[480px]"
                >
                  {/* Column Header */}
                  <div className="mb-3 flex items-center justify-between border-b border-subtle-token pb-2.5 px-1">
                    <span className="type-xs weight-bold uppercase tracking-wider text-token-primary">
                      {columnStatus}
                    </span>
                    <span className="inline-flex h-5 px-2 items-center justify-center rounded-full hover-token type-11 weight-bold text-token-primary">
                      {columnTasks.length}
                    </span>
                  </div>

                  {/* Column Task Cards */}
                  <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
                    {columnTasks.map((task) => (
                      <div
                        key={task.id}
                        className="group cursor-pointer rounded-2xl surface-card-token border border-token p-3.5 transition-all hover:border-token-strong shadow-token-small"
                        onClick={() => setSelectedTask(task)}
                      >
                        <span className="type-10 weight-extrabold uppercase tracking-wider text-token-accent accent-surface-token px-2 py-0.5 rounded-full">
                          {task.department}
                        </span>
                        <p className="mt-2 type-xs weight-bold text-token-primary line-clamp-2">
                          {task.title}
                        </p>
                        <div className="mt-3 flex items-center justify-between border-t border-subtle-token pt-2 type-11">
                          <span className="weight-semibold text-token-secondary truncate max-w-[120px]">
                            <AssigneeStack people={task.assigned} />
                          </span>
                          <button
                            className={cn(
                              "flex h-5 w-5 min-h-0 items-center justify-center rounded-full transition-colors",
                              task.status === "Completed"
                                ? "bg-token-success text-token-inverse"
                                : "field-token text-token-success hover:hover-token",
                            )}
                            onClick={(e) => handleToggleComplete(e, task.id)}
                          >
                            <Check size={11} strokeWidth={2.5} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Task Drawer */}
      <TaskDrawer
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
        onUpdateTask={handleUpdateTask}
        teams={teamsList}
        members={membersList}
        onMemberAdded={addOrganizer}
        isLead={isLead}
        readOnly={eventIsComplete}
      />

      {/* New Task Modal */}
      {error && (
        <p className="type-sm weight-semibold text-token-error">{error}</p>
      )}
      <NewTaskModal
        open={newTaskOpen && !eventIsComplete}
        onClose={() => setNewTaskOpen(false)}
        onCreateTask={handleCreateTask}
        teams={teamsList}
        members={membersList}
        onMemberAdded={addOrganizer}
      />
    </div>
  );
}
