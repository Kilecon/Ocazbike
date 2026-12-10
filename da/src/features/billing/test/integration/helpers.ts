import type { Mailer } from "../../../../shared/mail/Mailer";
import { createClientIntegrationFixture } from "../../../clients/test/integration/helpers";
import type { HtmlToPdfRenderer } from "../../application/ports";

export function createBillingIntegrationFixture(
  name: string,
  options: { mailer?: Mailer; pdfRenderer?: HtmlToPdfRenderer } = {},
) {
  const fixture = createClientIntegrationFixture(name, options);
  return Object.assign(fixture, { repository: fixture.operationRepository });
}
