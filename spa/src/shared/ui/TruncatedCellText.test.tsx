import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { TruncatedCellText } from "./TruncatedCellText";

function render(text: string) {
  return renderToStaticMarkup(<TruncatedCellText text={text} />);
}

describe("grid text truncation", () => {
  it("normalizes whitespace and accents without truncating at 70 characters", () => {
    expect(render("  Cafe\u0301\n  du cycle  ")).toContain(
      "Café du cycle</span>",
    );
    expect(render("a".repeat(70))).not.toContain('role="note"');
  });

  it("keeps the complete text available for the tooltip without growing on hover", () => {
    const text = "a".repeat(71);
    const html = render(text);
    expect(html).toContain(`>${text}</span>`);
    expect(html).toContain("line-clamp-2");
    expect(html).not.toContain("line-clamp-none");
    expect(html).toContain('tabindex="0"');
    expect(html).not.toContain("title=");
  });

  it("counts Unicode characters and escapes full text", () => {
    expect(render("🚲".repeat(71))).toContain(`${"🚲".repeat(71)}</span>`);
    expect(render(`${"a".repeat(71)}<script>`)).not.toContain("<script>");
  });
});
