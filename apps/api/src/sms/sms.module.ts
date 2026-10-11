import { Global, Module } from '@nestjs/common';
import { ConsoleSmsProvider, SmsProvider } from './sms.provider';

@Global()
@Module({
  providers: [{ provide: SmsProvider, useClass: ConsoleSmsProvider }],
  exports: [SmsProvider],
})
export class SmsModule {}
