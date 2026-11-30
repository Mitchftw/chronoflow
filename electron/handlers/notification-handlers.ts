import { app, ipcMain, Notification } from "electron";
import { logger } from "../utils/logger";

export interface NotificationRequest {
  title: string;
  body: string;
}

const MAX_TITLE_LENGTH = 120;
const MAX_BODY_LENGTH = 500;

/** Validate and trim a notification payload from a renderer. */
export function normalizeNotificationRequest(
  payload: unknown,
): { ok: true; title: string; body: string } | { ok: false; error: string } {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Invalid notification payload." };
  }
  const { title, body } = payload as Partial<NotificationRequest>;
  if (typeof title !== "string" || typeof body !== "string") {
    return { ok: false, error: "Notification title and body are required." };
  }
  const cleanTitle = title.trim().slice(0, MAX_TITLE_LENGTH);
  const cleanBody = body.trim().slice(0, MAX_BODY_LENGTH);
  if (!cleanTitle || !cleanBody) {
    return { ok: false, error: "Notification title and body cannot be empty." };
  }
  return { ok: true, title: cleanTitle, body: cleanBody };
}

/**
 * Desktop notifications requested by the add-ons (Focus completion, Breaks
 * reminders). The renderer decides whether the user enabled notifications;
 * this handler only validates and shows the native notification.
 */
export function registerNotificationHandlers(): void {
  if (process.platform === "win32") {
    // Windows needs a stable AppUserModelId for toasts to be attributed to the
    // app instead of showing as an unknown sender.
    app.setAppUserModelId("com.mitchftw.chronoflow");
  }

  ipcMain.handle("notifications:show", (_event, payload: unknown) => {
    const normalized = normalizeNotificationRequest(payload);
    if (!normalized.ok) {
      return { success: false, error: normalized.error };
    }
    if (!Notification.isSupported()) {
      return { success: false, error: "Desktop notifications are not supported." };
    }
    try {
      new Notification({
        title: normalized.title,
        body: normalized.body,
      }).show();
      return { success: true };
    } catch (error) {
      logger.error("Failed to show desktop notification:", error);
      return { success: false, error: "Could not show the notification." };
    }
  });
}
