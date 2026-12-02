import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

const signInWithPassword = vi.fn();
const signUpWithPassword = vi.fn();

vi.mock("../ExelynSessionProvider", () => ({
  useExelynSession: () => ({
    session: null,
    ready: true,
    configured: true,
    signInWithPassword,
    signUpWithPassword,
    signOut: vi.fn(),
  }),
}));

vi.mock("../supabase-auth", () => ({
  describeAuthError: (message: string | null) => message || "Login gagal.",
  signInWithGitHub: vi.fn(),
}));

vi.mock("./Threads", () => ({ default: () => null }));

import { AuthView } from "./AuthView";

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname}</div>;
}

function renderAuth(mode: "login" | "register") {
  const router = createMemoryRouter(
    [
      { path: "/login", element: <AuthView mode={mode} /> },
      { path: "/register", element: <AuthView mode={mode} /> },
      { path: "/conversations", element: <LocationProbe /> },
    ],
    { initialEntries: [mode === "login" ? "/login" : "/register"] },
  );
  return render(<RouterProvider router={router} />);
}

describe("AuthView", () => {
  beforeEach(() => {
    signInWithPassword.mockReset();
    signUpWithPassword.mockReset();
  });

  it("creates an account with email and password, then enters the workspace", async () => {
    signUpWithPassword.mockResolvedValue(undefined);
    renderAuth("register");

    fireEvent.change(screen.getByPlaceholderText("Your name (optional)"), {
      target: { value: "  Ada Lovelace  " },
    });
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), {
      target: { value: "ada@example.com" },
    });
    fireEvent.change(
      screen.getByPlaceholderText(/At least 8 characters|Your password/),
      {
        target: { value: "secret123" },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(signUpWithPassword).toHaveBeenCalledWith(
        "ada@example.com",
        "secret123",
        "Ada Lovelace",
      );
    });
    expect(await screen.findByTestId("location")).toHaveTextContent(
      "/conversations",
    );
  });

  it("shows the sign-in error without leaving the page", async () => {
    signInWithPassword.mockRejectedValue(
      new Error("Email atau password salah."),
    );
    renderAuth("login");

    fireEvent.change(screen.getByPlaceholderText("you@example.com"), {
      target: { value: "ada@example.com" },
    });
    fireEvent.change(
      screen.getByPlaceholderText(/At least 8 characters|Your password/),
      {
        target: { value: "wrong-password" },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Email atau password salah.",
    );
    expect(screen.queryByTestId("location")).not.toBeInTheDocument();
  });
});
