import { isPending } from "@/lib/registration";
export function MemberName({ member, children }) {
  const name = children ?? member?.name;
  if (!isPending(member)) return name;
  return (
    <span
      className="pending-member"
      title="Not registered"
      data-registration="pending"
    >
      {name}
      <span className="sr-only"> (not registered)</span>
    </span>
  );
}

export function MemberNames({ people }) {
  return people.map((member, i) => (
    <span key={member.id}>
      {i ? ", " : ""}
      <MemberName member={member} />
    </span>
  ));
}
