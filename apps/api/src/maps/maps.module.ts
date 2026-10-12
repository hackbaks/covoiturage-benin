import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleMapsProvider } from './google.provider';
import { MapsController } from './maps.controller';
import { MapsService } from './maps.service';
import { MapsProvider } from './maps.types';
import { StubMapsProvider } from './stub.provider';
import type { Env } from '../config/env';

@Global()
@Module({
  controllers: [MapsController],
  providers: [
    {
      provide: MapsProvider,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): MapsProvider =>
        config.get('MAPS_PROVIDER', { infer: true }) === 'google'
          ? new GoogleMapsProvider(config.get('GOOGLE_MAPS_API_KEY', { infer: true })!)
          : new StubMapsProvider(),
    },
    MapsService,
  ],
  exports: [MapsService],
})
export class MapsModule {}
