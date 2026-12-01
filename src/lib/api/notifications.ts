import { apiFetch } from "./client";

export type NotificationType =
  | "INQUIRY"
  | "OFFER_VIEWED"
  | "OFFER_REPLY"
  | "PAYMENT"
  | "TASK"
  | "BOOKING"
  | "CLIENT"
  | "REVIEW"
  | "TRIAL_ENDING"
  | "PAYMENT_FAILED"
  | "IMPORT";

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  /** The values `type` is rendered with in the viewer's language; null on older rows (use title/body). */
  params: NotificationParams | null;
  /** Path inside the dashboard, without the agency slug (e.g. "/offers/abc"). */
  link: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationParams {
  /** An automatic import: how it went, the feed's origin and how many rows or properties. */
  status?: "FAILED" | "PARTIAL" | "HELD";
  source?: string;
  count?: number;
  name?: string;
  message?: string | null;
  who?: string | null;
  offer?: string;
  amount?: string;
  property?: string | null;
  title?: string;
  /** ISO date (YYYY-MM-DD). */
  due?: string | null;
  /** A review's stars (1–5) and its text. */
  rating?: number;
  text?: string | null;
  /** ISO date (YYYY-MM-DD) the free trial ends. */
  date?: string;
}

export interface NotificationFeed {
  unread: number;
  items: AppNotification[];
}

export function listNotifications(token: string) {
  return apiFetch<NotificationFeed>("/api/notifications/", { token });
}

export function markNotification(token: string, id: string, read: boolean) {
  return apiFetch<AppNotification>(`/api/notifications/${id}`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ read }),
  });
}

export function deleteNotification(token: string, id: string) {
  return apiFetch<void>(`/api/notifications/${id}`, { method: "DELETE", token });
}

export function markAllNotificationsRead(token: string) {
  return apiFetch<{ updated: number }>("/api/notifications/read-all", {
    method: "POST",
    token,
  });
}
