import { MemberName } from "@/components/common/MemberName";
import { apiFetch } from "@/lib/api";
import { useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { getApiBase } from "@/lib/api";

export function AssigneePicker({
  members,
  value,
  onChange,
  onMemberAdded,
  busy,
  setBusy,
}) {
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const user = useAppStore((state) => state.currentUser);
  const eventId = useAppStore((state) => state.activeEvent?.id);
  const self = members.find((member) => member.userId === user.id);
  const options = self
    ? members
    : [
        { id: "self", name: user.name, teamName: "Organizers", user },
        ...members,
      ];
  const terms = query.trim().toLowerCase().split(/\s+/);
  const matches = options.filter((member) => {
    const text = [member.name, member.teamName, member.role, member.user?.email]
      .join(" ")
      .toLowerCase();
    return terms.every((term) => text.includes(term));
  });

  async function assignSelf() {
    if (self) {
      if (!value.includes(self.id)) onChange([...value, self.id]);
      setQuery("");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await apiFetch(
        `${getApiBase()}/events/${eventId}/organizing-teams/self`,
        {
          method: "PUT",
        },
      );
      if (!response.ok)
        throw new Error(
          response.status === 404
            ? "Reload the API to enable organizer assignment."
            : "Could not assign you. Please try again.",
        );
      const { member } = await response.json();
      const profile = { ...member, teamName: member.orgTeam.name };
      onMemberAdded(profile);
      onChange([...value, member.id], profile);
      setQuery("");
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset disabled={busy} className="min-w-0 space-y-2">
      <legend className="type-xs weight-semibold text-token-muted">
        Assigned to · {value.length} selected
      </legend>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((id) => {
            const selected = members.find((member) => member.id === id);
            const name = selected?.name || "Member";
            return (
              <button
                key={id}
                type="button"
                aria-label={`Remove ${name}`}
                onClick={() => onChange(value.filter((other) => other !== id))}
                className="rounded-full px-2.5 py-1 accent-surface-token text-token-accent type-xs"
              >
                <MemberName member={selected}>{name}</MemberName> ×
              </button>
            );
          })}
        </div>
      )}
      <div className="flex items-center gap-2">
        <input
          type="search"
          aria-label="Search members"
          placeholder="Search name, team or email"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
          className="h-9 min-w-0 flex-1 rounded-full field-token border border-token px-3 type-xs text-token-primary"
        />
        <button
          type="button"
          onClick={assignSelf}
          disabled={self && value.includes(self.id)}
          className="rounded-full accent-surface-token text-token-accent px-3 h-9 type-xs weight-bold disabled:opacity-60"
        >
          {busy ? "Adding…" : "Assign to me"}
        </button>
      </div>
      {error && (
        <p role="alert" className="type-xs text-token-error">
          {error}
        </p>
      )}
      <div className="max-h-40 overflow-y-auto rounded-2xl border border-token p-1">
        {!matches.length && (
          <p className="p-2 type-xs text-token-muted">No matching members</p>
        )}
        {matches.map((member) => (
          <label
            key={member.id}
            className="flex items-center gap-2 rounded-xl p-2 type-xs cursor-pointer hover:field-token"
          >
            <input
              type="checkbox"
              checked={value.includes(member.id)}
              onChange={(event) => {
                if (member.id === "self") return assignSelf();
                onChange(
                  event.target.checked
                    ? [...value, member.id]
                    : value.filter((id) => id !== member.id),
                );
              }}
            />
            <span>
              <MemberName member={member} /> · {member.teamName}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
