import { afterEach, describe, expect, it, vi } from "vitest";

import { exposePreview } from "#/api/preview-service";

vi.mock("#/api/backend-registry/active-store", () => ({
  getActiveBackend: () => ({
    backend: {
      host: "https://space.example/",
      apiKey: "session-key",
    },
    orgId: null,
  }),
}));

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("exposePreview", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks the backend to expose the port and upgrades its URL to HTTPS", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ url: "http://space.example/preview/3000/", port: 3000 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(exposePreview(3000)).resolves.toBe(
      "https://space.example/preview/3000/",
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "https://space.example/preview/expose",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "x-session-api-key": "session-key",
        }),
        body: JSON.stringify({ port: 3000 }),
      }),
    );
  });

  it("surfaces the backend error instead of opening a blank frame", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ error: "nothing is listening on 127.0.0.1:3000" }, 503),
      ),
    );

    await expect(exposePreview(3000)).rejects.toThrow(
      "nothing is listening on 127.0.0.1:3000",
    );
  });
});
