/** Ports of the support feature, implemented by its adapters. */
import type {
  CreateSupportRequestInput,
  SupportRequestListItem,
  SupportRequestRecord,
  SupportRequestStatus,
  SupportRequestType,
} from "../domain/supportRequest";

export type NotificationClaimResult =
  | { claimed: true; request: SupportRequestRecord }
  | {
      claimed: false;
      reason: "not_found" | "cooldown" | "in_progress" | "closed";
      retryAt?: string;
    };

export interface SupportRequestPage {
  requests: SupportRequestListItem[];
  page: number;
  limit: number;
  total: number;
}

export interface SupportRequestRepository {
  create(input: CreateSupportRequestInput): Promise<SupportRequestRecord>;
  claimNotification(id: number, now: Date): Promise<NotificationClaimResult>;
  completeNotification(
    id: number,
    status: "sent" | "failed",
    notifiedAt: Date,
  ): Promise<SupportRequestRecord>;
  /** Returns null when the request does not exist. */
  setStatus(
    id: number,
    status: Exclude<SupportRequestStatus, "created">,
  ): Promise<SupportRequestRecord | null>;
  listPage(input: {
    page: number;
    limit: number;
    type?: SupportRequestType;
    status?: SupportRequestStatus;
  }): Promise<SupportRequestPage>;
}

export interface SupportNotifier {
  notify(request: SupportRequestRecord): Promise<void>;
}
