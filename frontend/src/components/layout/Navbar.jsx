import { initials } from "@/lib/identity";
import { PageHelp } from "./PageHelp";
import { ThemePicker } from "@/components/ui/ThemePicker";
// Purpose: Navbar implements this source module.
import { ChevronDown, Menu, Plus, Search, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { GlassButton } from "@/components/glass/GlassButton";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/lib/utils";

// Renders the compact top navigation controls.
export function Navbar({ onMenuOpen }) {
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [query, setQuery] = useState("");
  const matches = (events) =>
    events.filter((event) =>
      event.name.toLowerCase().includes(query.trim().toLowerCase()),
    );
  const dropdownRef = useRef(null);

  const currentUser = useAppStore((state) => state.currentUser);
  const role = useAppStore((state) => state.role);
  const events = useAppStore((state) => state.events);
  const activeEvent = useAppStore((state) => state.activeEvent);
  const setActiveEvent = useAppStore((state) => state.setActiveEvent);
  const isLead = role === "lead";
  // Maps the active route to its breadcrumb label.
  const pageTitle =
    {
      "/dashboard": "Dashboard",
      "/participants": "Participants",
      "/tasks": "Tasks",
      "/duties": "Duties",
      "/teams": "Teams",
      "/run-of-show": "Run of Show",
      "/inventory": "Inventory",
      "/resources": "Resources",
      "/issues": "Issues",
      "/settings": "Settings",
    }[location.pathname] || "Mission Control";

  useEffect(() => {
    const updateScrolled = () => setScrolled(window.scrollY > 8);
    updateScrolled();
    window.addEventListener("scroll", updateScrolled, { passive: true });
    return () => window.removeEventListener("scroll", updateScrolled);
  }, []);

  useEffect(() => {
    // Closes the control when interaction moves outside its boundary.
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <header
      className={cn(
        "app-navbar sticky top-0 z-20 surface-token py-2 border-b border-subtle-token transition-colors",
        scrolled && "app-navbar-scrolled",
      )}
    >
      <div className="flex h-12 items-center px-1">
        <GlassButton
          onClick={onMenuOpen}
          className="flex lg:hidden h-8 w-8 min-h-0 p-0"
          icon={<Menu size={18} strokeWidth={1.75} />}
          aria-label="Open navigation"
        />

        {/* Breadcrumb */}
        <div className="app-navbar-breadcrumb flex items-center gap-1.5 type-xs weight-semibold text-token-secondary">
          <span className="text-token-muted">Convene</span>
          <span className="text-token-muted">/</span>
          <span className="text-token-primary weight-bold">{pageTitle}</span>
        </div>

        <div className="flex-1" />

        {/* Right Section Controls */}
        <div className="app-navbar-controls flex items-center gap-3">
          <PageHelp key={pageTitle} page={pageTitle} />
          <ThemePicker compact />
          {/* Current Event Selector */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setDropdownOpen((prev) => !prev)}
              className="flex max-w-[46vw] md:max-w-[32vw] items-center gap-2 h-9 rounded-full field-token border border-token px-3.5 type-xs weight-bold text-token-primary hover:hover-token cursor-pointer transition-colors"
            >
              <span className="truncate" title={activeEvent?.name}>
                {activeEvent?.name || "Select Event"}
              </span>
              <ChevronDown
                size={13}
                className={cn(
                  "text-token-muted shrink-0 transition-transform",
                  dropdownOpen && "rotate-180",
                )}
              />
            </button>

            {/* Event Dropdown Menu */}
            {dropdownOpen && (
              <div className="absolute -right-12 sm:right-0 top-full mt-2 w-[min(19rem,85vw)] max-h-[65vh] overflow-y-auto rounded-2xl surface-card-token border border-token p-2 shadow-xl z-50">
                <p className="px-3 py-1.5 type-10 weight-bold uppercase tracking-wider text-token-muted">
                  Your Events
                </p>
                <label className="flex gap-2 items-center field-token rounded-xl px-3 py-2 my-1">
                  <Search size={15} />
                  <input
                    type="search"
                    className="w-full type-xs bg-transparent"
                    placeholder="Search events"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                {matches(events).length === 0 ? (
                  <p className="px-3 py-2 type-xs weight-medium text-token-muted">
                    No events found
                  </p>
                ) : (
                  matches(events).map((evt) => (
                    <button
                      type="button"
                      title={evt.name}
                      key={evt.id}
                      onClick={() => {
                        setActiveEvent(evt);
                        setQuery("");
                        setDropdownOpen(false);
                      }}
                      className={cn(
                        "flex w-full gap-2 items-center justify-between rounded-xl px-3 py-2 type-xs weight-semibold cursor-pointer transition-colors",
                        evt.id === activeEvent?.id
                          ? "accent-surface-token text-token-accent"
                          : "text-token-secondary hover:field-token",
                      )}
                    >
                      <span className="truncate">{evt.name}</span>
                      <span className="type-10 text-token-muted weight-normal">
                        {evt.type}
                      </span>
                    </button>
                  ))
                )}
                <div className="mt-2 pt-2 border-t border-subtle-token space-y-1">
                  <Link
                    to="/onboarding?join=1"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-1.5 type-xs weight-bold text-token-accent hover:accent-surface-token"
                  >
                    <Plus size={14} /> Join Existing Event
                  </Link>
                  <Link
                    to="/onboarding"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-1.5 type-xs weight-bold text-token-accent hover:accent-surface-token transition-colors"
                  >
                    <Plus size={14} /> Create New Event
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Actual event access */}
          <div
            className="app-access-pill flex items-center gap-1.5 h-9 rounded-full accent-surface-token border border-token-accent/20 px-3 type-xs weight-bold text-token-accent"
            title="Your access for the selected event"
          >
            <ShieldCheck size={14} />
            <span className="app-access-label">
              {isLead ? "Organizer" : "Member"}
            </span>
          </div>

          {/* Profile Avatar */}
          <UserAvatar
            initials={initials(currentUser?.name)}
            className="h-8 w-8 type-xs accent-surface-token text-token-accent"
          />
        </div>
      </div>
    </header>
  );
}
