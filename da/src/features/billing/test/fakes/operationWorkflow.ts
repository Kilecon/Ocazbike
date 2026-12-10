import { unconfiguredMailer } from "../../../../shared/mail/Mailer";
import { GotenbergPdfRenderer } from "../../../../shared/pdf/GotenbergPdfRenderer";
import { BillingDocumentEmailService } from "../../application/BillingDocumentEmailService";
import { OperationWorkflow } from "../../application/OperationWorkflow";
import type { OperationRepository } from "../../application/ports";
import { billingDocumentFormatter } from "../../presentation/billingDocumentFormatter";
import { InMemoryDocumentEmailLog } from "./InMemoryDocumentEmailLog";

/** A workflow over `repository` whose emails are never configured. */
export function operationWorkflow(
  repository: OperationRepository,
  now?: () => number,
) {
  const emails = new InMemoryDocumentEmailLog();
  return new OperationWorkflow(
    repository,
    new BillingDocumentEmailService(
      unconfiguredMailer,
      emails,
      billingDocumentFormatter(new GotenbergPdfRenderer(undefined)),
    ),
    emails,
    now,
  );
}
