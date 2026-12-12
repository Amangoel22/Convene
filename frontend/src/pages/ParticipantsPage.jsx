import { MemberName } from "@/components/common/MemberName";
import { apiFetch } from "@/lib/api";
import { FileDown, FileUp, Plus, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { GlassButton } from "@/components/glass/GlassButton";
import { cn } from "@/lib/utils";
import { PageTitle } from "@/components/ui/PageTitle";
import { useAppStore } from "@/store/useAppStore";
import { isEventComplete } from "@/lib/utils";
import { getApiBase } from "@/lib/api";
import { ParticipantDrawer } from "@/components/participants/ParticipantDrawer";
import {
  CreateParticipantModal,
  ImportModal,
} from "@/components/participants/ParticipantModals";
import {
  MiniBadge,
  SelectFilter,
  StatusText,
  StatusPill,
} from "@/components/participants/ParticipantsComponents";

const API_BASE = getApiBase();

// Delays a value update until input activity settles.
function useDebouncedValue(value, delay = 180) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

// Renders participant management for the active event.
export function ParticipantsPage() {
  const [teams, setTeams] = useState([]);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [status, setStatus] = useState("All Statuses");
  const [college, setCollege] = useState("All Colleges");
  const [sort, setSort] = useState("Team A-Z");
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [selectedMember, setSelectedMember] = useState(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const role = useAppStore((state) => state.role);
  const activeEvent = useAppStore((state) => state.activeEvent);
  const isLead = role === "lead";
  const eventIsComplete = isEventComplete(activeEvent, new Date());

  const loadEventTeams = useCallback(async () => {
    setLoading(true);
    const eventId = activeEvent.id;

    try {
      const res = await apiFetch(`${API_BASE}/events/${eventId}`);

      if (res.ok) {
        const data = await res.json();
        const rawTeams = data.event?.participantTeams || [];
        const rawParticipants = data.event?.participants || [];

        const registrations = new Map(
          rawParticipants.map((ep) => [ep.userId || ep.user?.id, ep]),
        );

        const mappedTeams = rawTeams.map((t) => {
          const leadMember =
            t.members?.find((m) => m.role === "lead") || t.members?.[0];
          const leader = leadMember?.user
            ? {
                registered: leadMember.user.registered,
                name: leadMember.user.name,
                email: leadMember.user.email,
                phone: leadMember.user.phone || "N/A",
                initials: leadMember.user.name
                  ? leadMember.user.name.substring(0, 2).toUpperCase()
                  : "U",
              }
            : {
                name: "Team Lead",
                email: "lead@convene.test",
                phone: "N/A",
                initials: "TL",
              };

          const members = (t.members || []).map((m) => {
            const userId = m.userId || m.user?.id;
            const registration = registrations.get(userId);
            const checkInStatus = registration?.checkInStatus || "Unconfirmed";
            return {
              id: registration?.id,
              userId,
              registered: m.user?.registered,
              name: m.user?.name || "Participant",
              email: m.user?.email || "participant@convene.test",
              phone: m.user?.phone || "N/A",
              college: t.description || "Convene Campus",
              role: m.role === "lead" ? "Team Lead" : "Member",
              status:
                checkInStatus === "Checked_In" ? "Checked In" : checkInStatus,
              notes: registration?.internalNotes || "",
              initials: m.user?.name
                ? m.user.name.substring(0, 2).toUpperCase()
                : "P",
            };
          });

          return {
            id: t.id,
            team: t.teamCode || t.name,
            teamName: t.name,
            college: t.description || "Convene Campus",
            status: t.status || "Confirmed",
            notes: t.internalNotes || "",
            leader,
            members,
          };
        });

        const teamUserIds = new Set(
          mappedTeams.flatMap((t) => t.members.map((m) => m.userId)),
        );

        rawParticipants.forEach((ep) => {
          if (ep.user && !teamUserIds.has(ep.user.id)) {
            let memberStatus = ep.checkInStatus || "Unconfirmed";
            if (memberStatus === "Checked_In") memberStatus = "Checked In";
            const pNotes = ep.internalNotes || "";

            mappedTeams.push({
              id: ep.id,
              standalone: true,
              team: ep.participantCode || `IND-${ep.user.id.substring(0, 4)}`,
              teamName: `${ep.user.name}'s Team`,
              college: "Individual",
              status: memberStatus,
              notes: pNotes,
              leader: {
                registered: ep.user.registered,
                name: ep.user.name,
                email: ep.user.email,
                phone: ep.user.phone || "N/A",
                initials: ep.user.name
                  ? ep.user.name.substring(0, 2).toUpperCase()
                  : "P",
              },
              members: [
                {
                  id: ep.id,
                  userId: ep.user.id,
                  registered: ep.user.registered,
                  name: ep.user.name,
                  email: ep.user.email,
                  phone: ep.user.phone || "N/A",
                  college: "Individual",
                  role: "Team Lead",
                  status: memberStatus,
                  notes: pNotes,
                  initials: ep.user.name
                    ? ep.user.name.substring(0, 2).toUpperCase()
                    : "P",
                },
              ],
            });
          }
        });

        setTeams(mappedTeams);
        setLoading(false);
        return;
      }
    } catch (err) {
      console.warn("Failed to fetch event teams from backend:", err.message);
    }

    setTeams([]);
    setLoading(false);
  }, [activeEvent]);

  useEffect(() => {
    loadEventTeams();
  }, [loadEventTeams]);

  const teamMatchesStatus = useCallback((team, targetStatus) => {
    if (!targetStatus || targetStatus === "All Statuses") return true;

    return team.status === targetStatus;
  }, []);

  const counts = useMemo(() => {
    return {
      total: teams.length,
      checkedIn: teams.filter((t) => teamMatchesStatus(t, "Checked In")).length,
      confirmed: teams.filter((t) => teamMatchesStatus(t, "Confirmed")).length,
      unconfirmed: teams.filter((t) => teamMatchesStatus(t, "Unconfirmed"))
        .length,
      rejected: teams.filter((t) => teamMatchesStatus(t, "Rejected")).length,
    };
  }, [teams, teamMatchesStatus]);

  const filteredTeams = useMemo(() => {
    const query = debouncedSearch.trim().toLowerCase();
    return teams
      .filter((team) => {
        const matchesSearch =
          !query ||
          [
            team.team,
            team.teamName,
            team.leader?.name,
            ...team.members.flatMap((m) => [m.name, m.email, m.phone]),
            team.college,
            team.status,
          ].some((value) => value && value.toLowerCase().includes(query));

        const matchesStatus = teamMatchesStatus(team, status);
        const matchesCollege =
          college === "All Colleges" || team.college === college;

        return matchesSearch && matchesStatus && matchesCollege;
      })
      .sort((a, b) => {
        if (sort === "College") return a.college.localeCompare(b.college);
        if (sort === "Status") return a.status.localeCompare(b.status);
        return a.team.localeCompare(b.team, undefined, { numeric: true });
      });
  }, [college, debouncedSearch, sort, status, teams, teamMatchesStatus]);

  const handleCloseDrawer = () => {
    setError("");
    setSelectedTeam(null);
    setSelectedMember(null);
  };

  // The server must confirm the change before the drawer or list reflects it.
  const saveRecord = async (teamId, memberId, changes) => {
    const isMember = Boolean(memberId);
    const path = isMember
      ? `participants/${memberId}/status`
      : `teams/${teamId}/${changes.status ? "status" : "notes"}`;
    setError("");
    try {
      const response = await apiFetch(
        `${API_BASE}/participants/${activeEvent.id}/${path}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            [isMember ? "checkInStatus" : "status"]: changes.status,
            internalNotes: changes.notes,
          }),
        },
      );
      if (!response.ok)
        throw new Error("Could not save changes. Please try again.");
      const updateTeam = (team) => {
        if (!team) return team;
        if (!isMember)
          return team.id === teamId ? { ...team, ...changes } : team;
        return {
          ...team,
          ...(team.standalone && team.id === memberId ? changes : {}),
          members: team.members.map((m) =>
            m.id === memberId ? { ...m, ...changes } : m,
          ),
        };
      };
      setTeams((prev) => prev.map(updateTeam));
      setSelectedTeam(updateTeam);
      if (isMember)
        setSelectedMember((prev) =>
          prev?.id === memberId ? { ...prev, ...changes } : prev,
        );
      return true;
    } catch {
      setError("Could not save changes. Please try again.");
      return false;
    }
  };

  const handleCreateParticipant = async (data) => {
    setError("");
    try {
      const res = await apiFetch(
        `${API_BASE}/participants/${activeEvent.id}/register`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(data),
        },
      );
      if (!res.ok) throw new Error("Registration failed.");
      setCreateModalOpen(false);
      await loadEventTeams();
    } catch {
      setError(
        "Could not register the participant. Check the details and try again.",
      );
    }
  };

  // Purpose: download the current event participant directory in the import-compatible format.
  const handleExport = async () => {
    if (!activeEvent?.id) return;
    const response = await apiFetch(
      `${API_BASE}/participants/${activeEvent.id}/participants/export`,
      {},
    );
    if (!response.ok) return;
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${activeEvent.name || "event"}-participants.xlsx`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="participants-page space-y-8 w-full max-w-[1360px] mx-auto pb-16 pt-1">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <PageTitle>Participants</PageTitle>
          <p className="mt-1 type-sm text-token-secondary weight-medium">
            Manage teams, check-ins, and event operations.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {isLead && !eventIsComplete && (
            <GlassButton
              variant="secondary"
              icon={<FileUp size={16} strokeWidth={2} />}
              onClick={() => setImportOpen(true)}
              className="rounded-full"
            >
              Import workbook
            </GlassButton>
          )}
          <GlassButton
            variant="secondary"
            icon={<FileDown size={16} strokeWidth={2} />}
            className="rounded-full"
            onClick={handleExport}
          >
            Export
          </GlassButton>
          {isLead && !eventIsComplete && (
            <GlassButton
              variant="primary"
              icon={<Plus size={16} strokeWidth={2} />}
              onClick={() => setCreateModalOpen(true)}
              className="rounded-full"
            >
              Create Participant
            </GlassButton>
          )}
        </div>
      </div>

      {error && !selectedTeam && (
        <p role="alert" className="text-token-error">
          {error}
        </p>
      )}
      {/* Overview Banner */}
      <div className="participant-summary grid grid-cols-2 sm:grid-cols-5 gap-3.5">
        <button
          type="button"
          aria-pressed={status === "All Statuses"}
          onClick={() => setStatus("All Statuses")}
          className={cn(
            "text-left rounded-3xl surface-card-token border p-4 shadow-token-card transition-all cursor-pointer hover:border-token-accent/40",
            status === "All Statuses"
              ? "border-token-accent ring-2 ring-token-accent/20 bg-token-surface-light"
              : "border-token",
          )}
        >
          <p className="type-10 weight-bold uppercase tracking-wider text-token-muted">
            Total Teams
          </p>
          <p className="mt-1 type-2xl weight-bold text-token-primary">
            {counts.total}
          </p>
        </button>
        <button
          type="button"
          aria-pressed={status === "Checked In"}
          onClick={() => setStatus("Checked In")}
          className={cn(
            "text-left rounded-3xl surface-card-token border p-4 shadow-token-card transition-all cursor-pointer hover:border-token-success/40",
            status === "Checked In"
              ? "border-token-success ring-2 ring-token-success/20 bg-token-success-light"
              : "border-token",
          )}
        >
          <p className="type-10 weight-bold uppercase tracking-wider text-token-muted">
            Checked In
          </p>
          <p className="mt-1 type-2xl weight-bold text-token-success">
            {counts.checkedIn}
          </p>
        </button>
        <button
          type="button"
          aria-pressed={status === "Confirmed"}
          onClick={() => setStatus("Confirmed")}
          className={cn(
            "text-left rounded-3xl surface-card-token border p-4 shadow-token-card transition-all cursor-pointer hover:border-token-accent/40",
            status === "Confirmed"
              ? "border-token-accent ring-2 ring-token-accent/20 bg-token-accent-light"
              : "border-token",
          )}
        >
          <p className="type-10 weight-bold uppercase tracking-wider text-token-muted">
            Confirmed
          </p>
          <p className="mt-1 type-2xl weight-bold text-token-accent">
            {counts.confirmed}
          </p>
        </button>
        <button
          type="button"
          aria-pressed={status === "Unconfirmed"}
          onClick={() => setStatus("Unconfirmed")}
          className={cn(
            "text-left rounded-3xl surface-card-token border p-4 shadow-token-card transition-all cursor-pointer hover:border-token-warning/40",
            status === "Unconfirmed"
              ? "border-token-warning ring-2 ring-token-warning/20 bg-token-warning-light"
              : "border-token",
          )}
        >
          <p className="type-10 weight-bold uppercase tracking-wider text-token-muted">
            Unconfirmed
          </p>
          <p className="mt-1 type-2xl weight-bold text-token-warning">
            {counts.unconfirmed}
          </p>
        </button>
        <button
          type="button"
          aria-pressed={status === "Rejected"}
          onClick={() => setStatus("Rejected")}
          className={cn(
            "text-left rounded-3xl surface-card-token border p-4 shadow-token-card transition-all cursor-pointer hover:border-token-error/40",
            status === "Rejected"
              ? "border-token-error ring-2 ring-token-error/20 bg-token-error-light"
              : "border-token",
          )}
        >
          <p className="type-10 weight-bold uppercase tracking-wider text-token-muted">
            Rejected
          </p>
          <p className="mt-1 type-2xl weight-bold text-token-error">
            {counts.rejected}
          </p>
        </button>
      </div>

      {/* Search & Filters */}
      <div className="participant-filters flex flex-col gap-3 rounded-3xl surface-card-token border border-token p-3 sm:flex-row sm:items-center sm:justify-between shadow-token-card">
        <div className="flex flex-1 items-center gap-2 rounded-full field-token px-3.5 py-2">
          <Search size={16} strokeWidth={2} className="text-token-muted" />
          <input
            type="text"
            placeholder="Search people, teams or colleges"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="w-full bg-transparent outline-none type-xs weight-medium text-token-primary placeholder:text-token-muted"
            aria-label="Search participants"
          />
        </div>
        <div className="flex shrink-0 items-center gap-2 overflow-x-auto">
          <SelectFilter
            label="Status"
            value={status}
            onChange={setStatus}
            options={[
              "All Statuses",
              "Unconfirmed",
              "Confirmed",
              "Checked In",
              "Rejected",
            ]}
          />
          <SelectFilter
            label="College"
            value={college}
            onChange={setCollege}
            options={[
              "All Colleges",
              ...Array.from(new Set(teams.map((t) => t.college))),
            ]}
          />
          <SelectFilter
            label="Sort"
            value={sort}
            onChange={setSort}
            options={["Team A-Z", "College", "Status"]}
          />
        </div>
      </div>

      {/* Grouped Participant Teams List */}
      {loading ? (
        <div className="space-y-6">
          {Array.from({ length: 4 }).map((_, index) => (
            <LoadingSkeleton key={index} className="h-48 rounded-3xl" />
          ))}
        </div>
      ) : filteredTeams.length === 0 ? (
        <div className="p-10 text-center rounded-3xl border border-token surface-card-token">
          <EmptyState
            title="No matching participants found."
            description="Create a participant or import a workbook to start building your event directory."
            actionLabel={
              isLead && !eventIsComplete ? "Create Participant" : undefined
            }
            onAction={isLead ? () => setCreateModalOpen(true) : undefined}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {filteredTeams.map((team, index) => (
            <div
              key={team.id}
              className="rounded-3xl surface-card-token border border-token overflow-hidden transition-colors hover:border-token-strong shadow-token-card"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between surface-token px-6 py-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono type-xs weight-bold text-token-accent accent-surface-token px-3 py-1 rounded-full shrink-0">
                    {/* Purpose: show a compact display number while retaining the real team identity in data. */}
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h3 className="type-base weight-bold text-token-primary">
                      {team.standalone ? (
                        <MemberName member={team.leader}>
                          {team.teamName}
                        </MemberName>
                      ) : (
                        team.teamName
                      )}
                    </h3>
                    <span className="type-xs weight-semibold text-token-secondary">
                      • Leader:{" "}
                      <strong className="text-token-primary weight-bold">
                        <MemberName member={team.leader} />
                      </strong>{" "}
                      • {team.members.length} Members
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <StatusPill status={team.status} />
                  <GlassButton
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedTeam(team);
                      setSelectedMember(
                        team.standalone ? team.members[0] : null,
                      );
                    }}
                    className="h-8 px-3.5 type-xs weight-bold rounded-full min-h-0 text-token-accent accent-surface-token border-token-accent/20 hover:bg-token-accent hover:text-token-inverse cursor-pointer"
                  >
                    View Details
                  </GlassButton>
                </div>
              </div>

              <div className="hidden xl:grid grid-cols-[1fr_1.85fr_120px_1.25fr_115px_80px] items-center gap-3 bg-token-header px-6 py-2 type-10 weight-bold uppercase tracking-wider text-token-muted">
                <span>Participant</span>
                <span>Email</span>
                <span>Phone</span>
                <span>College / Org</span>
                <span>Status</span>
                <span className="text-right">Role</span>
              </div>

              <div>
                {team.members.map((member) => {
                  const isLeader = member.role === "Team Lead";

                  return (
                    <div
                      key={member.id || member.email}
                      onClick={() => {
                        setSelectedTeam(team);
                        setSelectedMember(member);
                      }}
                      className="participant-row group grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1fr_1.85fr_120px_1.25fr_115px_80px] items-center gap-3 px-6 py-3 type-xs transition-colors hover-surface-token cursor-pointer"
                    >
                      <div className="flex items-center min-w-0">
                        <p className="weight-bold text-token-primary [overflow-wrap:anywhere]">
                          <MemberName member={member} />
                        </p>
                      </div>

                      <div className="min-w-0">
                        <span className="weight-medium text-token-secondary [overflow-wrap:anywhere]">
                          {member.email}
                        </span>
                      </div>

                      <div className="min-w-0 [overflow-wrap:anywhere]">
                        <span className="weight-medium text-token-secondary">
                          {member.phone}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <span className="weight-semibold text-token-primary [overflow-wrap:anywhere]">
                          {member.college || team.college || "Convene Campus"}
                        </span>
                      </div>

                      <div className="shrink-0">
                        <StatusText status={member.status || "Confirmed"} />
                      </div>

                      <div className="text-left sm:text-right shrink-0">
                        {isLeader ? (
                          <MiniBadge tone="warning">Leader</MiniBadge>
                        ) : (
                          <MiniBadge tone="neutral">Member</MiniBadge>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <ParticipantDrawer
        team={selectedTeam}
        member={selectedMember}
        onClose={handleCloseDrawer}
        isLead={
          isLead &&
          !eventIsComplete &&
          (!selectedMember || Boolean(selectedMember.id))
        }
        error={error}
        onUpdateTeamStatus={(id, status) => saveRecord(id, null, { status })}
        onUpdateMemberStatus={(teamId, id, status) =>
          saveRecord(teamId, id, { status })
        }
        onSaveNotes={(_, teamId, id, notes) =>
          saveRecord(teamId, id, { notes })
        }
      />
      <CreateParticipantModal
        open={createModalOpen}
        onClose={() => {
          setCreateModalOpen(false);
          setError("");
        }}
        error={error}
        onSubmit={handleCreateParticipant}
        teams={teams.filter((team) => !team.standalone)}
      />
      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        eventId={activeEvent?.id}
        onImported={loadEventTeams}
      />
    </div>
  );
}
