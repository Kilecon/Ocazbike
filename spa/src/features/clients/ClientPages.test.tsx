import { afterEach, describe, expect, it } from "bun:test";
import { CurrentUserContext } from "@/features/auth/CurrentUser";
import { admin } from "@/features/auth/testing";
import fr from "@/shared/i18n/translations/fr.json";
import {
  createDom,
  domQueries,
  setValue,
  type TestDom,
  waitFor,
} from "@/shared/test/dom";
import { json } from "@/shared/test/mockFetch";
import { AdminToastProvider } from "@/shared/ui/AdminToast";
import { Client360Page } from "./Client360Page";
import { ClientDetailPage } from "./ClientDetailPage";

let dom: TestDom | undefined;
const originalFetch = globalThis.fetch;
afterEach(async () => {
  await dom?.cleanup();
  dom = undefined;
  globalThis.fetch = originalFetch;
});
const { hasElement, element, button, click, submit } = domQueries(() => dom);

describe("client pages", () => {
  it("marks the required first and last names in the client creation dialog", async () => {
    globalThis.fetch = (async (_input) =>
      json({ clients: [], page: 1, limit: 10, total: 0 })) as typeof fetch;
    dom = await createDom("/admin/clients");
    await dom.render(
      <AdminToastProvider>
        <Client360Page openCreate />
      </AdminToastProvider>,
    );
    for (const [id, label] of [
      ["client-firstname", fr.clientFirstName],
      ["client-lastname", fr.clientLastName],
    ]) {
      expect(element(`label[for="${id}"]`).textContent).toBe(`${label}*`);
      expect((element(`#${id}`) as HTMLInputElement).required).toBe(true);
    }
  });

  it("loads the client directory and displays professional business details", async () => {
    const requests: string[] = [];
    globalThis.fetch = (async (input) => {
      const url = new URL(String(input));
      requests.push(`${url.pathname}${url.search}`);
      return json({
        clients: [
          {
            id: 5,
            firstname: "Ada",
            lastname: "Lovelace",
            email: "ada@example.test",
            phonenumber: "06 00 00 00 00",
            address: null,
            addressComplement: null,
            isProfessional: true,
            companyName: "Cycle Co",
            siret: "12345678900012",
          },
        ],
        page: 1,
        limit: 10,
        total: 1,
      });
    }) as typeof fetch;
    dom = await createDom("/admin/clients");
    await dom.render(
      <AdminToastProvider>
        <Client360Page />
      </AdminToastProvider>,
    );
    await waitFor(() => hasElement('a[href="/admin/clients/5"]'));

    expect(
      requests.filter((request) => request.startsWith("/clients")),
    ).toEqual(["/clients?page=1&limit=10"]);
    expect(
      dom.container.querySelector('a[href="/admin/clients/5"]')?.textContent,
    ).toContain("LOVELACE Ada");
    expect(dom.container.textContent).toContain("Cycle Co");
  });

  it("discards client edits on cancel and persists normalized changes on save", async () => {
    const client = {
      id: 5,
      firstname: "Ada",
      lastname: "Martin",
      email: "ada@example.test",
      phonenumber: "",
      address: "",
      addressComplement: "",
      identityCardNumber: "123",
      privatenote: "Note client",
      isProfessional: false,
      siret: null,
      companyName: null,
      createdAtMs: 1,
      lastModificationMs: 1,
    };
    let saved: Record<string, unknown> | undefined;
    globalThis.fetch = (async (url, options) => {
      const path = new URL(String(url)).pathname;
      if (path === "/clients/5") {
        if (options?.method === "PUT") {
          saved = JSON.parse(String(options.body));
          return json({ ...client, ...saved });
        }
        return json(client);
      }
      if (path === "/operations") return json({ operations: [], total: 0 });
      return json({});
    }) as typeof fetch;
    dom = await createDom("/admin/clients/5");
    await dom.render(
      <AdminToastProvider>
        <CurrentUserContext.Provider value={admin}>
          <ClientDetailPage clientId={5} />
        </CurrentUserContext.Provider>
      </AdminToastProvider>,
    );
    await waitFor(() => hasElement("#client-email"));
    const field = (id: string) => element(`#${id}`) as HTMLInputElement;
    // Controls inside a disabled fieldset are disabled with it.
    const disabled = (id: string) =>
      field(id).disabled ||
      (field(id).closest("fieldset") as HTMLFieldSetElement | null)
        ?.disabled === true;
    for (const id of [
      "client-firstname",
      "client-lastname",
      "client-email",
      "client-phone",
      "client-address",
      "client-address-complement",
      "client-identity-card-number",
      "client-since",
    ]) {
      expect(disabled(id)).toBe(true);
    }
    expect(field("client-phone").value).toBe("");
    expect((element("#client-private-note") as HTMLTextAreaElement).value).toBe(
      "Note client",
    );
    expect(dom.container.querySelector("dl")).toBeNull();
    expect(dom.container.querySelector("dialog")).toBeNull();
    expect(
      dom.container
        .querySelector('label[for="client-firstname"]')
        ?.textContent?.includes("*"),
    ).toBe(false);

    await click(button(fr.editClient));
    expect(disabled("client-email")).toBe(false);
    expect(field("client-since").readOnly).toBe(true);
    expect(dom.container.querySelector("dialog")).toBeNull();
    expect(element('label[for="client-address-complement"]').textContent).toBe(
      "Complément d’adresse",
    );
    expect(element('label[for="client-firstname"]').textContent).toBe(
      `${fr.clientFirstName}*`,
    );
    await setValue(element("#client-email"), "discard@example.test");
    await click(button(fr.cancel));
    expect(disabled("client-email")).toBe(true);
    expect(field("client-email").value).toBe("ada@example.test");

    await click(button(fr.switchToProfessional));
    expect(element("dialog").textContent).toContain(
      fr.switchToProfessionalTitle,
    );
    await click(button(fr.cancel));
    expect(dom.container.querySelector("dialog")).toBeNull();
    expect(dom.container.querySelector("#client-company")).toBeNull();
    await click(button(fr.switchToProfessional));
    await click(
      [...dom.container.querySelectorAll("dialog button")].find(
        (item) => item.textContent === fr.switchToProfessional,
      ) as unknown as HTMLElement,
    );
    expect(dom.container.querySelector("dialog")).toBeNull();
    expect(disabled("client-company")).toBe(false);
    await setValue(element("#client-email"), " new@example.test ");
    await setValue(element("#client-company"), "  Cycle Co  ");
    await submit("form");
    expect(saved).toMatchObject({
      email: "new@example.test",
      isProfessional: true,
      companyName: "Cycle Co",
      siret: null,
    });
    await waitFor(() => disabled("client-company"));
    expect(field("client-company").value).toBe("Cycle Co");
  });
});
