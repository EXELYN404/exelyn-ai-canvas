import { describe, expect, it } from "vitest";
import routes from "#/routes";

describe("root index route", () => {
  it("renders the EXELYN landing page at the deployment root", () => {
    const indexRoute = routes.find(
      (route) => "index" in route && route.index === true,
    );

    expect(indexRoute?.file).toBe("routes/landing.tsx");
  });

  it("keeps the authenticated app shell off the landing, login, and register routes", () => {
    const rootLayout = routes.find(
      (route) => route.file === "routes/root-layout.tsx",
    );

    expect(rootLayout?.children?.some((route) => route.index)).toBe(false);
    expect(routes.some((route) => route.file === "routes/login.tsx")).toBe(
      true,
    );
    expect(routes.some((route) => route.file === "routes/register.tsx")).toBe(
      true,
    );
  });
});
