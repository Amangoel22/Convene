// Purpose: useAppStore implements this source module.
import { create } from "zustand";
import {
  getInitialConveneTheme,
  isConveneTheme,
} from "@/constants/conveneTheme";
import { STORAGE_KEYS } from "@/constants/storage";

if (typeof window !== "undefined")
  localStorage.removeItem(STORAGE_KEYS.authToken);
export const initialEvents = [];

// Keeps the legacy store field stable while the product uses one unified visual system.
const getInitialTheme = () => "convene";

export const useAppStore = create((set) => ({
  currentUser: null,

  sidebarExpanded: true,
  theme: getInitialTheme(),
  themePalette: getInitialConveneTheme(),
  role: "lead", // "lead" | "member"
  events: [],
  eventsHydrated: false,
  activeEvent: null,
  hasOnboarded: false,

  setUserSession: (user) => set({ currentUser: user }),
  clearSession: () => {
    localStorage.removeItem(STORAGE_KEYS.authToken);
    set({
      currentUser: null,

      events: [],
      eventsHydrated: false,
      activeEvent: null,
    });
  },
  setRole: (role) => set({ role }),
  setThemePalette: (themePalette) => {
    if (!isConveneTheme(themePalette)) return;
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEYS.themePalette, themePalette);
      document.documentElement.dataset.convenePalette = themePalette;
    }
    set({ themePalette });
  },
  setActiveEvent: (event) =>
    set({
      activeEvent: event,
      role: event?.accessLevel === "lead" ? "lead" : "member",
    }),
  addEvent: (newEvent) =>
    set((state) => {
      const event = {
        ...newEvent,
        userRole: newEvent.userRole || "organizer",
        accessLevel: newEvent.accessLevel || "lead",
      };
      return {
        events: [event, ...state.events],
        eventsHydrated: true,
        activeEvent: event,
        role: event.accessLevel === "lead" ? "lead" : "member",
        hasOnboarded: true,
      };
    }),
  saveStage: (stage) =>
    set((state) => {
      const event = state.events.find((item) => item.id === stage.eventId);
      if (!event) return state;
      const stages = event.stages.some((item) => item.id === stage.id)
        ? event.stages.map((item) => (item.id === stage.id ? stage : item))
        : [...event.stages, stage];
      const updatedEvent = { ...event, stages };
      return {
        events: state.events.map((item) =>
          item.id === event.id ? updatedEvent : item,
        ),
        activeEvent:
          state.activeEvent?.id === event.id ? updatedEvent : state.activeEvent,
      };
    }),
  deleteStageFromActiveEvent: (stageId) =>
    set((state) => {
      if (!state.activeEvent) return state;
      const updatedStages = state.activeEvent.stages.filter(
        (s) => s.id !== stageId,
      );
      const updatedActiveEvent = {
        ...state.activeEvent,
        stages: updatedStages,
      };
      const updatedEvents = state.events.map((e) =>
        e.id === state.activeEvent.id ? updatedActiveEvent : e,
      );
      return { activeEvent: updatedActiveEvent, events: updatedEvents };
    }),
  completeOnboarding: () => set({ hasOnboarded: true }),
  resetOnboarding: () => set({ hasOnboarded: false }),
  setSidebarExpanded: (expanded) => set({ sidebarExpanded: expanded }),
  // Keeps old callers safe without allowing a second visual mode to return.
  toggleTheme: () => set({ theme: "convene" }),
}));
