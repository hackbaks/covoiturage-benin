import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Env } from '../config/env';
import { HttpSmsProvider } from './http-sms.provider';
import { ConsoleSmsProvider, SmsProvider } from './sms.provider';
import { TwilioInboundController } from './twilio-inbound.controller';
import { TwilioSmsProvider } from './twilio-sms.provider';

@Global()
@Module({
  controllers: [TwilioInboundController],
  providers: [
    {
      provide: SmsProvider,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): SmsProvider => {
        const provider = config.get('SMS_PROVIDER', { infer: true });
        if (provider === 'twilio') {
          const messagingServiceSid = config.get('TWILIO_MESSAGING_SERVICE_SID', { infer: true });
          return new TwilioSmsProvider(
            config.get('TWILIO_ACCOUNT_SID', { infer: true })!,
            config.get('TWILIO_AUTH_TOKEN', { infer: true })!,
            messagingServiceSid ? { messagingServiceSid } : { from: config.get('TWILIO_FROM', { infer: true })! },
          );
        }
        return provider === 'http'
          ? new HttpSmsProvider(config.get('SMS_API_URL', { infer: true })!, config.get('SMS_API_KEY', { infer: true })!, config.get('SMS_SENDER', { infer: true }))
          : new ConsoleSmsProvider();
      },
    },
  ],
  exports: [SmsProvider],
})
export class SmsModule {}
