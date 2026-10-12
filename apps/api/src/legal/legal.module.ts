import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LegalController } from './legal.controller';
import { LegalGuard } from './legal.guard';
import { LegalService } from './legal.service';

@Global()
@Module({ imports: [AuthModule], controllers: [LegalController], providers: [LegalService, LegalGuard], exports: [LegalService, LegalGuard] })
export class LegalModule {}
