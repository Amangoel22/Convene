// Purpose: GlassModal implements this source module.
import { AnimatePresence, motion } from "framer-motion";
import { modalAnimation } from "@/motion";
import { cn } from "@/lib/utils";

// Renders the shared animated modal shell.
export function GlassModal({ open, className, children, title, onClose }) {
  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[60] grid place-items-center bg-black/25 p-3 sm:p-6 backdrop-blur-sm"
          {...modalAnimation}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={cn(
              "glass-surface w-full min-w-0 max-w-lg rounded-3xl p-5 max-h-[90dvh] overflow-y-auto",
              className,
            )}
          >
            {title && (
              <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="type-lg weight-bold text-token-primary">
                  {title}
                </h2>
                {onClose && (
                  <button
                    type="button"
                    aria-label="Close dialog"
                    className="rounded-full field-token h-8 w-8 shrink-0"
                    onClick={onClose}
                  >
                    ×
                  </button>
                )}
              </div>
            )}
            {children}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
