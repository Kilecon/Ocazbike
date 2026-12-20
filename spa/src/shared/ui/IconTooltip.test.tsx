import { afterEach, describe, expect, it } from "bun:test";
import { createDom, interact, type TestDom } from "@/shared/test/dom";
import { IconTooltip } from "./IconTooltip";

let dom: TestDom | undefined;
afterEach(async () => {
  await dom?.cleanup();
  dom = undefined;
});

describe("icon tooltip", () => {
  it("shows the legend label on hover and focus, and hides it on Escape", async () => {
    dom = await createDom();
    await dom.render(
      <IconTooltip label="Due tomorrow" standalone>
        <svg aria-hidden="true" />
      </IconTooltip>,
    );
    const { browser } = dom;
    const icon = dom.container.querySelector("[role=img]");
    const tooltip = () => dom?.browser.document.querySelector("[role=tooltip]");
    expect(icon?.getAttribute("aria-label")).toBe("Due tomorrow");
    expect(icon?.getAttribute("tabindex")).toBe("0");
    expect(tooltip()).toBeNull();

    await interact(() =>
      icon?.dispatchEvent(
        new browser.MouseEvent("mouseover", { bubbles: true }),
      ),
    );
    expect(tooltip()?.textContent).toBe("Due tomorrow");
    expect(icon?.getAttribute("aria-describedby")).toBe(tooltip()?.id ?? "");

    await interact(() =>
      icon?.dispatchEvent(
        new browser.KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
        }),
      ),
    );
    expect(tooltip()).toBeNull();

    await interact(() =>
      icon?.dispatchEvent(new browser.FocusEvent("focusin", { bubbles: true })),
    );
    expect(tooltip()?.textContent).toBe("Due tomorrow");
  });

  it("stays hidden when the caller says the label is already fully visible", async () => {
    dom = await createDom();
    await dom.render(
      <IconTooltip label="Short" shouldShow={() => false}>
        <span>Short</span>
      </IconTooltip>,
    );
    const { browser } = dom;
    const anchor = dom.container.firstElementChild;
    await interact(() =>
      anchor?.dispatchEvent(
        new browser.MouseEvent("mouseover", { bubbles: true }),
      ),
    );
    expect(browser.document.querySelector("[role=tooltip]")).toBeNull();
  });
});
