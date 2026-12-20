import type { DocumentIssuer } from "@ocazbike/billing-documents";
import { shopDay } from "../../../kernel/shopCalendar";
import {
  type Mailer,
  MailNotConfiguredError,
} from "../../../shared/mail/Mailer";
import { logger } from "../../../shared/observability/logger";
import { BillingEmailError } from "../domain/errors";
import type { DocumentKind } from "../domain/vocabulary";
import type {
  BillingDocumentFormatter,
  BillingDocumentSender,
  BillingEmailResult,
  DocumentEmailLog,
  DocumentIssuerSource,
} from "./ports";
import type { OperationRecord } from "./views";

const UNKNOWN_ISSUER: DocumentIssuer = {
  name: "",
  address: "",
  phone: "",
  secondaryPhone: "",
  email: "",
  siret: "",
  apeCode: "",
  vatNumber: "",
  bankName: "",
  iban: "",
  bic: "",
};

/** Calendar day in the shop timezone, used for the one-email-per-day limit. */
export function billingEmailDay(timestampMs: number): string {
  return shopDay(timestampMs);
}

export class BillingDocumentEmailService implements BillingDocumentSender {
  constructor(
    private readonly mailer: Mailer,
    private readonly log: DocumentEmailLog,
    private readonly formatter: BillingDocumentFormatter,
    private readonly issuer?: DocumentIssuerSource,
    private readonly now: () => number = Date.now,
  ) {}

  async send(
    operation: OperationRecord,
    kind: DocumentKind,
  ): Promise<BillingEmailResult> {
    const snapshot = operation.snapshots.find((item) => item.kind === kind);
    if (!snapshot) {
      throw new BillingEmailError(
        "DOCUMENT_NOT_FOUND",
        `No ${kind} exists for this operation`,
      );
    }
    const recipient = operation.client.email.trim();
    if (!recipient) {
      throw new BillingEmailError(
        "CLIENT_EMAIL_MISSING",
        "The client has no email address",
      );
    }
    const sentAt = this.now();
    const day = billingEmailDay(sentAt);
    if (!(await this.log.reserve(operation.id, kind, day, sentAt))) {
      throw new BillingEmailError(
        "EMAIL_ALREADY_SENT_TODAY",
        `This ${kind} was already emailed today`,
      );
    }
    try {
      const issuer = (await this.issuer?.get()) ?? UNKNOWN_ISSUER;
      const message = this.formatter.composeEmail(operation, snapshot, issuer);
      const pdf = await this.formatter.renderPdf(snapshot, issuer);
      await this.mailer.send({
        to: recipient,
        replyTo: issuer.email || undefined,
        subject: message.subject,
        text: message.text,
        html: message.html,
        attachments: [
          {
            filename: message.filename,
            content: pdf,
            contentType: "application/pdf",
          },
        ],
      });
    } catch (error) {
      await this.log.release(operation.id, kind, day);
      if (error instanceof MailNotConfiguredError) {
        throw new BillingEmailError(
          "EMAIL_NOT_CONFIGURED",
          "Email sending is not configured",
        );
      }
      const cause =
        error instanceof Error && error.cause instanceof Error
          ? error.cause
          : error;
      // Only log error codes: SMTP messages may contain the client address.
      logger.error({
        message: "Billing email delivery failed",
        operationId: operation.id,
        kind,
        errorCode: (cause as { code?: unknown })?.code,
        responseCode: (cause as { responseCode?: unknown })?.responseCode,
      });
      throw new BillingEmailError(
        "EMAIL_DELIVERY_FAILED",
        "The email could not be delivered",
      );
    }
    await this.log.confirm(operation.id, kind, day);
    return { kind, sentAt };
  }
}
