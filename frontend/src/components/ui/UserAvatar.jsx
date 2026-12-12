import { isPending } from "@/lib/registration";
// Purpose: UserAvatar implements this source module.
import { cn } from "@/lib/utils";

// Renders a user image or initials fallback.
export function UserAvatar({ initials, image, className, member }) {
  return (
    <span
      data-registration={isPending(member) ? "pending" : undefined}
      title={isPending(member) ? "Not registered" : undefined}
      className={cn(
        "inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-token-inverse/60 surface-card-token/60 type-sm weight-bold text-token-primary shadow-sm",
        className,
      )}
    >
      {image ? (
        <img src={image} alt="" className="h-full w-full object-cover" />
      ) : (
        initials
      )}
    </span>
  );
}
