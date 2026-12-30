export interface PushSubscriptionPayload {
  readonly endpoint: string;
  readonly keys: {
    readonly p256dh: string;
    readonly auth: string;
  };
}

export interface PushNotificationMessage {
  readonly title: string;
  readonly body: string;
  readonly url?: string;
  readonly tag?: string;
}

export interface PushProvider {
  send(
    subscription: PushSubscriptionPayload,
    message: PushNotificationMessage,
  ): Promise<void>;
}
