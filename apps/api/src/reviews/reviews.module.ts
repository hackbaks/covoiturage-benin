import { Module } from '@nestjs/common';
import { DriversModule } from '../drivers/drivers.module';
import { RolesGuard } from '../auth/roles.guard';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';

@Module({ imports: [DriversModule], controllers: [ReviewsController], providers: [ReviewsService, RolesGuard], exports: [ReviewsService] })
export class ReviewsModule {}
