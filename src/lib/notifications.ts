/** Notifications carry the request number only, never what the request says. */
export const NOTIFICATION_TEXT = {
  submitted: "is a new request",
  assigned: "was assigned to you",
  in_progress: "is now in progress",
  waiting_info: "needs more information from you",
  resolved: "is resolved. Please confirm the result",
  closed: "was closed",
  rejected: "was rejected",
  reopened: "was reopened by the requester",
  replied: "has a new reply",
} as const;

export type NotificationKind = keyof typeof NOTIFICATION_TEXT;
