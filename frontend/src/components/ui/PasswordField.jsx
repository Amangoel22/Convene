import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export function PasswordField({ label, className, ...props }) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <span className="relative block">
      <input
        {...props}
        aria-label={label}
        type={visible ? "text" : "password"}
        className={className}
        style={{ paddingRight: "2.75rem" }}
      />
      <button
        type="button"
        className="absolute right-1 top-1/2 -translate-y-1/2 p-2 rounded-full text-token-secondary"
        aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
        aria-pressed={visible}
        onClick={() => setVisible(!visible)}
      >
        <Icon size={17} aria-hidden="true" />
      </button>
    </span>
  );
}
