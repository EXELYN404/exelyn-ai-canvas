import { create } from "zustand";

interface BrowserState {
  // URL of the last page the agent navigated to in the browser panel.
  url: string;
  // Public HTTPS URL the agent exposed for a live preview. When set, the panel
  // renders an iframe instead of the last screenshot.
  liveUrl: string;
  // Base64-encoded screenshot of the browser window, when the tool provides one.
  screenshotSrc: string;
}

interface BrowserStore extends BrowserState {
  setUrl: (url: string) => void;
  setLiveUrl: (liveUrl: string) => void;
  setScreenshotSrc: (screenshotSrc: string) => void;
  reset: () => void;
}

const initialState: BrowserState = {
  url: "",
  liveUrl: "",
  screenshotSrc: "",
};

export const useBrowserStore = create<BrowserStore>((set) => ({
  ...initialState,
  setUrl: (url: string) => set({ url }),
  setLiveUrl: (liveUrl: string) => set({ liveUrl }),
  setScreenshotSrc: (screenshotSrc: string) => set({ screenshotSrc }),
  reset: () => set(initialState),
}));
