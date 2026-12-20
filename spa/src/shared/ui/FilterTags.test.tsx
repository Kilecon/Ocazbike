import { afterEach, describe, expect, it } from "bun:test";
import { createDom, interact, type TestDom } from "@/shared/test/dom";
import { FilterTags } from "./FilterTags";

let dom: TestDom | undefined;
afterEach(async () => {
  await dom?.cleanup();
  dom = undefined;
});

describe("active filter overflow", () => {
  it("uses the available space on resize and keeps hidden filters removable", async () => {
    dom = await createDom();
    dom.browser.document.head.insertAdjacentHTML(
      "beforeend",
      "<style>.gap-2 { column-gap: 8px; }</style>",
    );
    let available = 116;
    const prototype = dom.browser.HTMLElement.prototype;
    Object.defineProperty(prototype, "clientWidth", {
      configurable: true,
      get: () => available,
    });
    Object.defineProperty(prototype, "getBoundingClientRect", {
      configurable: true,
      value(this: HTMLElement) {
        const width =
          this.tagName === "BUTTON"
            ? 40
            : this.textContent === "+10" || this.textContent === "+11"
              ? 30
              : 20;
        return { width };
      },
    });
    const removed: string[] = [];
    const filters = Array.from({ length: 11 }, (_, index) => ({
      key: String(index),
      label: `Filter ${index}`,
      removeLabel: `Remove ${index}`,
      onRemove: () => removed.push(String(index)),
    }));
    await dom.render(<FilterTags filters={filters} />);
    const summary = () => dom?.container.querySelector("summary");
    expect(summary()?.textContent).toBe("+9");
    await interact(() => {
      const buttons = dom?.container.querySelectorAll("button") ?? [];
      Array.from(buttons)
        .find((button) => button.getAttribute("aria-label") === "Remove 10")
        ?.click();
    });
    expect(removed).toEqual(["10"]);

    available = 520;
    await interact(() => window.dispatchEvent(new Event("resize")));
    expect(summary()).toBeNull();
    available = 25;
    await interact(() => window.dispatchEvent(new Event("resize")));
    expect(summary()?.textContent).toBe("+11");
  });
});
