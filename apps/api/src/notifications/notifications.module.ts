import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditService } from '../admin/audit.service';
import { RolesGuard } from '../auth/roles.guard';
import { ConsoleEmailProvider, EmailProvider } from './email.provider';
import { ResendEmailProvider } from './resend-email.provider';
import { ExpoPushProvider } from './expo-push.provider';
import { FcmPushProvider, ConsolePushProvider, PushProvider } from './push.provider';
import { NotificationCenterService } from './notification-center.service';
import { NotificationsAdminController, NotificationsController } from './notifications.controller';
import { NotificationsAdminService } from './notifications-admin.service';
import { NotificationsService } from './notifications.service';
import type { Env } from '../config/env';

@Global()
@Module({
  controllers: [NotificationsController, NotificationsAdminController],
  providers: [
    {
      provide: EmailProvider,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): EmailProvider => {
        if (config.get('EMAIL_PROVIDER', { infer: true }) !== 'resend') return new ConsoleEmailProvider();
        // La présence de la clé et de l'expéditeur est garantie par la validation de la configuration (config/env.ts).
        return new ResendEmailProvider(config.get('RESEND_API_KEY', { infer: true }) as string, config.get('EMAIL_FROM', { infer: true }) as string);
      },
    },
    NotificationCenterService,
    NotificationsAdminService,
    AuditService,
    RolesGuard,
    {
      provide: PushProvider,
      inject: [ConfigService],
      useFactory: async (config: ConfigService<Env, true>): Promise<PushProvider> => {
        const kind = config.get('PUSH_PROVIDER', { infer: true });
        if (kind === 'expo') return new ExpoPushProvider(config.get('EXPO_ACCESS_TOKEN', { infer: true }));
        if (kind !== 'fcm') return new ConsolePushProvider();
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
  exports: [NotificationsService, EmailProvider],
})
export class NotificationsModule {}
