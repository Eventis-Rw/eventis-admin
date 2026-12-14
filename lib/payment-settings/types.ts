export type PaymentPlatform = "findlove" | "organiser";
export type PaymentMode = "manual" | "automatic";

export interface PaymentModeSetting {
  platform: PaymentPlatform;
  mode: PaymentMode;
  updatedAt: string;
  updatedById: string | null;
}

export interface PaymentModesResponse {
  items: PaymentModeSetting[];
}

export interface PaypackSubscriptionsStatus {
  configured: boolean;
  webhookSecretConfigured: boolean;
  killSwitchEnabled: boolean;
  environment: "development" | "production";
  lastWebhookReceivedAt: string | null;
  lastWebhookEventType: string | null;
}

export interface TestConnectionResult {
  ok: boolean;
  detail: string;
}
