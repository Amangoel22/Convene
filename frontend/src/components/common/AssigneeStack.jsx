import { MemberNames } from "@/components/common/MemberName";
import { UserAvatar } from "@/components/ui/UserAvatar";

export function AssigneeStack({ people }) {
  if (!people.length)
    return <span className="type-xs text-token-muted">Unassigned</span>;
  const names = people.map((person) => person.name).join(", ");
  return (
    <span
      className="inline-flex items-center min-w-0 gap-2 type-xs"
      title={names}
      aria-label={names}
    >
      <span className="flex -space-x-1.5 shrink-0">
        {people.slice(0, 3).map((member) => (
          <UserAvatar
            key={member.id}
            member={member}
            image={member.user?.avatarUrl}
            initials={member.name
              .split(" ")
              .map((part) => part[0])
              .join("")
              .slice(0, 2)
              .toUpperCase()}
            className="h-7 w-7 type-10 accent-surface-token text-token-accent border border-token"
          />
        ))}
      </span>
      {people.length > 3 ? (
        "+" + (people.length - 3)
      ) : (
        <span className="truncate">
          <MemberNames people={people} />
        </span>
      )}
    </span>
  );
}
