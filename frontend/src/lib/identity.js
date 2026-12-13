export function initials(name) {
  const parts = name?.trim().split(/\s+/).filter(Boolean) || [];
  return parts.length
    ? [parts[0], ...(parts.length > 1 ? [parts.at(-1)] : [])]
        .map((part) => Array.from(part)[0])
        .join("")
        .toUpperCase()
    : "?";
}
export function position(role) {
  const key = role?.trim().toLowerCase().replace(/[ _]/g, "-");
  if (["lead", "leader"].includes(key)) return "leader";
  if (["co-lead", "co-leader"].includes(key)) return "co-leader";
  return "member";
}
export const positionLabels = {
  leader: "Lead",
  "co-leader": "Co-lead",
  member: "Member",
};
export function roster(members) {
  const rank = { leader: 0, "co-leader": 1, member: 2 };
  return members
    .map((m) => ({ ...m, role: position(m.role) }))
    .sort((a, b) => rank[a.role] - rank[b.role]);
}
export const passwordHint =
  "Use at least 8 characters, including one uppercase letter and one special character (maximum 72 UTF-8 bytes).";
export function validPassword(value) {
  return (
    Array.from(value.trim()).length >= 8 &&
    /\p{Lu}/u.test(value) &&
    /[\p{P}\p{S}]/u.test(value) &&
    new TextEncoder().encode(value).length <= 72
  );
}
