export function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function validEmail(value) {
  return value.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

// Prefer exact addresses for legacy accounts. Never guess between case variants.
export async function findAccount(client, email) {
  const exact = await client.user.findUnique({ where: { email } });
  if (exact) return exact;
  const matches = await client.user.findMany({
    where: { email: { equals: email, mode: "insensitive" } },
    take: 2,
  });
  if (matches.length > 1) throw new Error("Ambiguous account email");
  return matches[0] || null;
}
