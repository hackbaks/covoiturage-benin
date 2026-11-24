import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ContactModule } from './contact/contact.module';
import { AlertingExceptionFilter, errorAlertsFactory } from './common/error-alerts';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { LoggerModule } from 'nestjs-pino';
import { validateEnv } from './config/env';
import { PrismaModule } from './prisma/prisma.module';
import { SmsModule } from './sms/sms.module';
import { AuthModule } from './auth/auth.module';
import { HealthController } from './health/health.controller';
import { StorageModule } from './storage/storage.module';
import { UsersModule } from './users/users.module';
import { DriversModule } from './drivers/drivers.module';
import { MapsModule } from './maps/maps.module';
import { SettingsModule } from './settings/settings.service';
import { TripsModule } from './trips/trips.module';
import { MatchingModule } from './matching/matching.module';
import { PlacesModule } from './places/places.module';
import { NotificationsModule } from './notifications/notifications.module';
import { BookingsModule } from './bookings/bookings.module';
import { MessagingModule } from './messaging/messaging.module';
import { ReviewsModule } from './reviews/reviews.module';
import { SafetyModule } from './safety/safety.module';
import { AdminModule } from './admin/admin.module';
import { PaymentsModule } from './payments/payments.module';
import { PrivacyModule } from './privacy/privacy.module';
import { LegalModule } from './legal/legal.module';
import { IdentityModule } from './identity/identity.module';
import { VehiclesModule } from './vehicles/vehicles.module';
import { ReplacementModule } from './replacement/replacement.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    LoggerModule.forRoot({
      pinoHttp: {
        redact: ['req.headers.authorization', 'req.body.code', 'req.body.refreshToken'],
        autoLogging: { ignore: (req) => req.url === '/api/v1/health' },
      },
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    ScheduleModule.forRoot(),
    SmsModule,
    ContactModule,
    StorageModule,
    AuthModule,
    UsersModule,
    DriversModule,
    SettingsModule,
    MapsModule,
    TripsModule,
    MatchingModule,
    PlacesModule,
    NotificationsModule,
    BookingsModule,
    MessagingModule,
    ReviewsModule,
    SafetyModule,
    // Avant AdminModule : les routes statiques /admin/settings/commission passent avant /admin/settings/:key.
    PaymentsModule,
    AdminModule,
    PrivacyModule,
    LegalModule,
    IdentityModule,
    VehiclesModule,
    ReplacementModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    errorAlertsFactory,
    { provide: APP_FILTER, useClass: AlertingExceptionFilter },
  ],
})
export class AppModule {}
