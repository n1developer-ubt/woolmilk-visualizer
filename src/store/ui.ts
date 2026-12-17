import { create } from "zustand";

export type Theme = "light" | "dark";

const THEME_KEY = "woolmilk-theme";

function readTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

interface UiStore {
  sidebarCollapsed: boolean;
  theme: Theme;
  toggleSidebar: () => void;
  toggleTheme: () => void;
}

export const useUi = create<UiStore>((set, get) => ({
  sidebarCollapsed: true,
  theme: readTheme(),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  toggleTheme: () => {
    const theme: Theme = get().theme === "dark" ? "light" : "dark";
    applyTheme(theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // storage blocked: theme still applies for this session
    }
    set({ theme });
  },
}));

applyTheme(useUi.getState().theme);
