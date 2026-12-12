// Purpose: AppLayout implements this source module.
import { AnimatePresence } from "framer-motion";
import { Outlet } from "react-router";
import { useEffect, useState } from "react";
import { ContentContainer } from "@/components/layout/ContentContainer";
import { Navbar } from "@/components/layout/Navbar";
import { PageTransition } from "@/components/layout/PageTransition";
import { Sidebar } from "@/components/layout/Sidebar";
import { useAppStore } from "@/store/useAppStore";

// Composes the persistent navigation and routed page content.
export function AppLayout() {
  const eventId = useAppStore((state) => state.activeEvent?.id);
  const userId = useAppStore((state) => state.currentUser?.id);
  const themePalette = useAppStore((state) => state.themePalette);
  const [notice, setNotice] = useState(null);
  useEffect(() => {
    let timer;
    const show = ({ detail }) => {
      setNotice(detail);
      clearTimeout(timer);
      timer = setTimeout(() => setNotice(null), 3500);
    };
    window.addEventListener("convene:notice", show);
    return () => {
      window.removeEventListener("convene:notice", show);
      clearTimeout(timer);
    };
  }, []);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    if (eventId && userId)
      sessionStorage.setItem(`convene_event_${userId}`, eventId);
  }, [eventId, userId]);

  useEffect(() => {
    document.documentElement.dataset.theme = "convene";
    document.documentElement.dataset.convenePalette = themePalette;
  }, [themePalette]);

  return (
    <div
      className="app-background min-h-screen"
      data-theme="convene"
      data-convene-palette={themePalette}
    >
      {notice && (
        <div
          role={notice.error ? "alert" : "status"}
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[200] w-max max-w-[90vw] rounded-2xl border border-token px-5 py-3 shadow-xl surface-card-token type-sm weight-semibold ${notice.error ? "text-token-error" : "text-token-success"}`}
        >
          {notice.message}
        </div>
      )}
      <div className="flex min-h-screen w-full px-4 py-4 md:px-6 lg:px-8">
        <Sidebar
          mobileOpen={mobileNavOpen}
          onClose={() => setMobileNavOpen(false)}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-6 pl-0 lg:pl-64">
          <Navbar onMenuOpen={() => setMobileNavOpen(true)} />
          <AnimatePresence mode="wait">
            <PageTransition>
              <ContentContainer>
                <Outlet key={eventId} />
              </ContentContainer>
            </PageTransition>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
