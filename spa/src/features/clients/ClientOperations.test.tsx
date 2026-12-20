import { afterEach, expect, it } from "bun:test";
import fr from "@/shared/i18n/translations/fr.json";
import {
  createDom,
  domQueries,
  type TestDom,
  waitFor,
} from "@/shared/test/dom";
import { json } from "@/shared/test/mockFetch";
import { AdminToastProvider } from "@/shared/ui/AdminToast";
import { ClientOperations } from "./ClientOperations";

let dom: TestDom | undefined;
const originalFetch = globalThis.fetch;
afterEach(async () => {
  await dom?.cleanup();
  dom = undefined;
  globalThis.fetch = originalFetch;
});
const { element, button, click } = domQueries(() => dom);

it("shows one operation grid at a time, chosen with tabs, without search, filters or creation", async () => {
  const requested: string[] = [];
  globalThis.fetch = (async (input) => {
    const url = new URL(String(input));
    requested.push(url.searchParams.get("type") ?? "");
    return json({ operations: [], total: 0 });
  }) as typeof fetch;
  dom = await createDom("/admin/clients/42");
  await dom.render(
    <AdminToastProvider>
      <ClientOperations clientId={42} />
    </AdminToastProvider>,
  );
  await waitFor(() => requested.includes("repair"));
  await waitFor(() => requested.includes("rental"));
  const tabs = [...dom.container.querySelectorAll('[role="tab"]')];
  expect(tabs.map((tab) => tab.textContent)).toEqual([
    `${fr.operationFilterAll} (0)`,
    `${fr.adminRepairs} (0)`,
    `${fr.adminSales} (0)`,
    `${fr.adminBuybacks} (0)`,
    `${fr.adminRentals} (0)`,
  ]);
  expect(requested).toContain("");
  expect(element('[role="tab"][aria-selected="true"]').textContent).toContain(
    fr.operationFilterAll,
  );
  expect(dom.container.querySelectorAll("table")).toHaveLength(1);
  expect(element('[role="tabpanel"]').textContent).toContain(
    fr.clientOperationsAll,
  );

  await click(button(`${fr.adminSales} (0)`));
  await waitFor(() => requested.includes("sale"));
  expect(dom.container.querySelectorAll("table")).toHaveLength(1);
  expect(element('[role="tab"][aria-selected="true"]').textContent).toBe(
    `${fr.adminSales} (0)`,
  );
  expect(dom.container.querySelector('input[type="search"]')).toBeNull();
  expect(dom.container.textContent).not.toContain(fr.operationActiveFilters);
  expect(dom.container.textContent).not.toContain(fr.newOperation);
  expect(dom.container.querySelector("dialog")).toBeNull();
});
