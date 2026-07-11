import { create } from 'zustand';
import type { NavView } from '../types';

interface UIState {
  /* Sidebar */
  sidebarOpen: boolean;
  sidebarWidth: number;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;

  /* Right AI Panel */
  rightPanelOpen: boolean;
  rightPanelWidth: number;
  toggleRightPanel: () => void;
  setRightPanelOpen: (open: boolean) => void;

  /* Bottom Panel Tab: 'terminal' | 'simulate' */
  bottomTab: 'terminal' | 'simulate';
  setBottomTab: (tab: 'terminal' | 'simulate') => void;

  /* Terminal Panel */
  terminalOpen: boolean;
  terminalHeight: number;
  toggleTerminal: () => void;
  setTerminalOpen: (open: boolean) => void;
  setTerminalHeight: (height: number) => void;

  /* Simulation Panel */
  simPanelOpen: boolean;
  toggleSimPanel: () => void;
  setSimPanelOpen: (open: boolean) => void;

  /* Active navigation view */
  activeView: NavView;
  setActiveView: (view: NavView) => void;

  /* Active project context */
  activeProjectId: string | null;
  setActiveProjectId: (id: string | null) => void;
}

export const useUIStore = create<UIState>((set) => ({
  /* Sidebar defaults — open at 280px */
  sidebarOpen: true,
  sidebarWidth: 280,
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),

  /* Right panel defaults — closed by default */
  rightPanelOpen: false,
  rightPanelWidth: 360,
  toggleRightPanel: () => set((s) => ({ rightPanelOpen: !s.rightPanelOpen })),
  setRightPanelOpen: (open) => set({ rightPanelOpen: open }),

  /* Terminal panel defaults — closed, default height 200px */
  terminalOpen: false,
  terminalHeight: 200,
  toggleTerminal: () => set((s) => ({ terminalOpen: !s.terminalOpen })),
  setTerminalOpen: (open) => set({ terminalOpen: open }),
  setTerminalHeight: (height) => set({ terminalHeight: height }),

  /* Bottom panel tab defaults */
  bottomTab: 'terminal',
  setBottomTab: (tab) => set({ bottomTab: tab }),

  /* Simulation panel defaults — closed */
  simPanelOpen: false,
  toggleSimPanel: () => set((s) => ({ simPanelOpen: !s.simPanelOpen })),
  setSimPanelOpen: (open) => set({ simPanelOpen: open }),

  /* Navigation */
  activeView: 'explorer',
  setActiveView: (view) => set({ activeView: view }),

  /* Project */
  activeProjectId: null,
  setActiveProjectId: (id) => set({ activeProjectId: id }),
}));