import "@mantine/core/styles.css";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// Mock virtual:pwa-register/react (its virtual module ID fails under Vitest on Windows)
vi.mock("virtual:pwa-register/react", () => ({
  useRegisterSW: () => ({
    needRefresh: [false, vi.fn()],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: vi.fn(),
  }),
}));

// Mock matchMedia for Mantine's color scheme detection
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// Mock ResizeObserver for Mantine's FloatingIndicator
class ResizeObserverMock implements ResizeObserver {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  constructor(_callback: ResizeObserverCallback) {}
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.ResizeObserver = ResizeObserverMock;

afterEach(() => {
  cleanup();
  // Clear persisted Redux state between tests so jsdom localStorage does not
  // leak across tests on Node versions where localStorage is functional.
  try {
    if (typeof window.localStorage?.clear === "function") {
      window.localStorage.clear();
    }
  } catch {
    // Ignore environments where accessing localStorage is disallowed.
  }
});
