import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Env } from '../config/env';
import { HttpSmsProvider } from './http-sms.provider';
import { ConsoleSmsProvider, SmsProvider } from './sms.provider';

@Global()
@Module({
  providers: [
    {
      provide: SmsProvider,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): SmsProvider =>
        config.get('SMS_PROVIDER', { infer: true }) === 'http'
          ? new HttpSmsProvider(config.get('SMS_API_URL', { infer: true })!, config.get('SMS_API_KEY', { infer: true })!, config.get('SMS_SENDER', { infer: true }))
          : new ConsoleSmsProvider(),
    },
  ],
  exports: [SmsProvider],
})
export class SmsModule {}
