import { describe, expect, it } from "vitest";
import {
  getMobileTopBarState,
  getMobileTopBarTitleKey,
} from "#/utils/mobile-section-nav";
import { I18nKey } from "#/i18n/declaration";

describe("getMobileTopBarState", () => {
  it("shows menu on settings and customize hubs", () => {
    expect(getMobileTopBarState("/settings")).toEqual({ mode: "menu" });
    expect(getMobileTopBarState("/customize")).toEqual({ mode: "menu" });
  });

  it("backs from settings detail pages to the settings hub", () => {
    expect(getMobileTopBarState("/settings/llm")).toEqual({
      mode: "back",
      backTo: "/settings",
      backLabelKey: I18nKey.SETTINGS$TITLE,
    });
  });

  it("backs from extension detail pages to the customize hub", () => {
    expect(getMobileTopBarState("/skills")).toEqual({
      mode: "back",
      backTo: "/customize",
      backLabelKey: I18nKey.NAV$CUSTOMIZE,
    });
    expect(getMobileTopBarState("/mcp")).toEqual({
      mode: "back",
      backTo: "/customize",
      backLabelKey: I18nKey.NAV$CUSTOMIZE,
    });
  });

  it("backs from the apps management page but not extension pages", () => {
    expect(getMobileTopBarState("/apps")).toEqual({
      mode: "back",
      backTo: "/customize",
      backLabelKey: I18nKey.NAV$CUSTOMIZE,
    });
    expect(getMobileTopBarState("/extensions/demo-page/hello")).toEqual({
      mode: "menu",
    });
  });

  it("shows menu on main app routes", () => {
    expect(getMobileTopBarState("/conversations")).toEqual({ mode: "menu" });
  });
});

describe("getMobileTopBarTitleKey", () => {
  it("names the settings and customize sections", () => {
    expect(getMobileTopBarTitleKey("/settings")).toBe(I18nKey.SETTINGS$TITLE);
    expect(getMobileTopBarTitleKey("/settings/llm")).toBe(
      I18nKey.SETTINGS$TITLE,
    );
    expect(getMobileTopBarTitleKey("/mcp")).toBe(I18nKey.NAV$CUSTOMIZE);
  });

  it("names chat, projects, and factories", () => {
    expect(getMobileTopBarTitleKey("/chat")).toBe(I18nKey.HOME$MODE_CHAT);
    expect(getMobileTopBarTitleKey("/conversations/abc")).toBe(
      I18nKey.SIDEBAR$NEW_CHAT,
    );
    expect(getMobileTopBarTitleKey("/projects/abc")).toBe(
      I18nKey.PROJECTS$TITLE,
    );
    expect(getMobileTopBarTitleKey("/factories/abc")).toBe(
      I18nKey.FACTORIES$NAV_LABEL,
    );
  });

  it("leaves uncatalogued routes to the caller's fallback", () => {
    expect(getMobileTopBarTitleKey("/history")).toBeNull();
  });
});
