import { afterEach, describe, expect, it, setSystemTime } from "bun:test";
import { createInstance } from "i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import fr from "@/shared/i18n/translations/fr.json";
import { RepairDates } from "./RepairDates";

const i18n = createInstance();
await i18n.init({ lng: "fr", resources: { fr: { translation: fr } } });
afterEach(() => setSystemTime());

describe("repair dates", () => {
  it("labels the rental grid with service start and end dates", () => {
    const html = renderToStaticMarkup(
      <I18nextProvider i18n={i18n}>
        <RepairDates
          createdAt={Date.UTC(2026, 9, 2, 12)}
          closedAt={Date.UTC(2026, 9, 8, 12)}
          language="fr"
          servicePeriod
        />
      </I18nextProvider>,
    );
    expect(html).toContain(`${fr.serviceStartDate}: 02/10/2026`);
    expect(html).toContain(`${fr.serviceEndDate}: 08/10/2026`);
    expect(html).not.toContain("Création");
    expect(html).not.toContain("Clôture");
  });
  it("displays creation and closure dates without hours", () => {
    const html = renderToStaticMarkup(
      <I18nextProvider i18n={i18n}>
        <RepairDates
          createdAt={Date.UTC(2026, 9, 1, 12, 34, 56)}
          closedAt={Date.UTC(2026, 9, 31, 12, 45, 12)}
          language="fr"
        />
      </I18nextProvider>,
    );
    expect(html).toContain("Création: 01/10/2026");
    expect(html).toContain("Clôture: 31/10/2026");
    expect(html).not.toContain("12:34");
    expect(html).not.toContain("12:45");
  });

  it("does not substitute a date when the repair is still open", () => {
    const html = renderToStaticMarkup(
      <I18nextProvider i18n={i18n}>
        <RepairDates
          createdAt={Date.UTC(2026, 9, 1, 12)}
          closedAt={null}
          language="fr"
        />
      </I18nextProvider>,
    );
    expect(html).toContain("Clôture: —");
  });

  it.each([
    [8, "text-[var(--oz-destructive)]"],
    [9, "text-[var(--oz-destructive)]"],
    [10, "text-[var(--oz-warning-text)]"],
    [11, ""],
  ])("highlights a deadline on October %i", (day, color) => {
    setSystemTime(new Date(2026, 9, 9, 12));
    const html = renderToStaticMarkup(
      <I18nextProvider i18n={i18n}>
        <RepairDates
          createdAt={Date.UTC(2026, 9, 1, 12)}
          closedAt={null}
          estimatedEndAt={Date.UTC(2026, 9, day, 23, 59, 59)}
          language="fr"
        />
      </I18nextProvider>,
    );
    expect(html).toContain(
      `À faire: <span class="${color}">${String(day).padStart(2, "0")}/10/2026`,
    );
    expect(html).not.toContain("Clôture");
  });

  it("shows a missing estimate without a warning and hides it after closure", () => {
    const render = (closedAt: number | null, estimatedEndAt: number | null) =>
      renderToStaticMarkup(
        <I18nextProvider i18n={i18n}>
          <RepairDates
            createdAt={Date.UTC(2026, 9, 1, 12)}
            closedAt={closedAt}
            estimatedEndAt={estimatedEndAt}
            language="fr"
          />
        </I18nextProvider>,
      );
    expect(render(null, null)).toContain('À faire: <span class="">—</span>');
    const closed = render(
      Date.UTC(2026, 9, 31, 12),
      Date.UTC(2026, 9, 8, 23, 59, 59),
    );
    expect(closed).toContain("Clôture: 31/10/2026");
    expect(closed).not.toContain("À faire");
    expect(closed).not.toContain("08/10/2026");
  });
});
