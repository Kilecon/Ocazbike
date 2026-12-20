import type { Mailer } from "../../shared/mail/Mailer";
import type { AccessControl } from "../auth/routes/authorization";
import { BillingDocumentEmailService } from "./application/BillingDocumentEmailService";
import { OperationQueries } from "./application/OperationQueries";
import { OperationWorkflow } from "./application/OperationWorkflow";
import type {
  DocumentEmailLog,
  DocumentIssuerSource,
  HtmlToPdfRenderer,
  OperationRepository,
} from "./application/ports";
import { billingDocumentFormatter } from "./presentation/billingDocumentFormatter";
import { createBillingOperationRoutes } from "./routes";

export interface BillingModuleDependencies {
  operations: OperationRepository;
  emailLog: DocumentEmailLog;
  mailer: Mailer;
  pdfRenderer: HtmlToPdfRenderer;
  /** The shop printed on documents; left blank when not provided. */
  issuer?: DocumentIssuerSource;
}

/** Operations, their quotes and invoices, and the emails carrying them. */
export function createBillingModule(
  dependencies: BillingModuleDependencies,
  access: AccessControl,
) {
  const documents = new BillingDocumentEmailService(
    dependencies.mailer,
    dependencies.emailLog,
    billingDocumentFormatter(dependencies.pdfRenderer),
    dependencies.issuer,
  );
  return createBillingOperationRoutes(
    new OperationWorkflow(
      dependencies.operations,
      documents,
      dependencies.emailLog,
    ),
    new OperationQueries(dependencies.operations, dependencies.emailLog),
    access,
  );
}
