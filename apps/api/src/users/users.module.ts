import { Module } from '@nestjs/common';
import { DataExportService } from './data-export.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({ controllers: [UsersController], providers: [UsersService, DataExportService], exports: [UsersService] })
export class UsersModule {}
