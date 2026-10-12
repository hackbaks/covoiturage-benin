import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FcmPushProvider, ConsolePushProvider, PushProvider } from './push.provider';
import { NotificationsService } from './notifications.service';
import type { Env } from '../config/env';

@Global()
@Module({
  providers: [
    {
      provide: PushProvider,
      inject: [ConfigService],
      useFactory: async (config: ConfigService<Env, true>): Promise<PushProvider> => {
        if (config.get('PUSH_PROVIDER', { infer: true }) !== 'fcm') return new ConsolePushProvider();
        // firebase-admin n'est chargé que si FCM est réellement configuré.
        const { initializeApp, cert } = await import('firebase-admin/app');
        const { getMessaging } = await import('firebase-admin/messaging');
        const credentials = JSON.parse(config.get('FCM_SERVICE_ACCOUNT_JSON', { infer: true })!);
        const app = initializeApp({ credential: cert(credentials) });
        new Logger('Push').log('Firebase Cloud Messaging initialisé');
        return new FcmPushProvider(getMessaging(app));
      },
    },
    NotificationsService,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
