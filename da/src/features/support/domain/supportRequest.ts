export const SUPPORT_REQUEST_TYPES = ["SR", "INC", "BUG"] as const;
export type SupportRequestType = (typeof SUPPORT_REQUEST_TYPES)[number];

export const SUPPORT_REQUEST_STATUSES = [
  "created",
  "pending",
  "closed",
] as const;
export type SupportRequestStatus = (typeof SUPPORT_REQUEST_STATUSES)[number];

export const SUPPORT_NOTIFICATION_STATUSES = [
  "pending",
  "sending",
  "sent",
  "failed",
] as const;
export type SupportNotificationStatus =
  (typeof SUPPORT_NOTIFICATION_STATUSES)[number];

export interface CreateSupportRequestInput {
  type: SupportRequestType;
  title: string;
  description: string;
  createdByUserId: number;
}

export interface SupportRequestRecord
  extends Omit<CreateSupportRequestInput, "createdByUserId"> {
  id: number;
  reference: string;
  status: SupportRequestStatus;
  createdByUserId: number | null;
  createdAt: string;
  discordNotificationStatus: SupportNotificationStatus;
  discordNotifiedAt: string | null;
  discordNotificationAttemptAt: string | null;
}

export type SupportRequestListItem = Omit<
  SupportRequestRecord,
  "createdByUserId"
>;

export function formatSupportReference(
  type: SupportRequestType,
  date: string,
  sequence: number,
): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error("Support request date must use YYYY-MM-DD format");
  }
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new Error("Support request sequence must be a positive integer");
  }
  return `${type}-${date}-${String(sequence).padStart(3, "0")}`;
}
