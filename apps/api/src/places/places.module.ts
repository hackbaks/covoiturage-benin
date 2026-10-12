import { Module } from '@nestjs/common';
import { DriversModule } from '../drivers/drivers.module';
import { RolesGuard } from '../auth/roles.guard';
import { MeetingPointsController } from './meeting-points.controller';

@Module({ imports: [DriversModule], controllers: [MeetingPointsController], providers: [RolesGuard] })
export class PlacesModule {}
