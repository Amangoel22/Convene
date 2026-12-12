// Participant imports create disabled placeholder accounts. Crew invites
// instead have a null userId until an account claims the event invitation.
export function isPending(member) {
  return (
    member?.registered === false ||
    (member?.registered === undefined && member?.userId === null)
  );
}
