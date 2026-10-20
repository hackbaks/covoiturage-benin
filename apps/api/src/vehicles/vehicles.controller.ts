import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminRoles, RolesGuard } from '../auth/roles.guard';
import { PageQuery } from '../common/query.dto';
import { VehicleDto } from '../drivers/drivers.dto';
import { AdminVehiclesService } from './admin-vehicles.service';
import { AddVehiclePhotosDto, UpdateVehicleDto, VehiclePhotoUploadDto, VerifyVehicleDto, ReviewVehicleDocumentDto } from './vehicles.dto';
import { VehiclesService } from './vehicles.service';

@ApiTags('vehicles')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class VehiclesController {
  constructor(private readonly vehicles: VehiclesService) {}

  // `drivers/vehicles` : alias conservés pour les anciennes versions de l'application.
  @Get(['vehicles', 'drivers/vehicles'])
  list(@CurrentUser() u: AuthUser) {
    return this.vehicles.list(u.id);
  }

  @Post(['vehicles', 'drivers/vehicles'])
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  create(@CurrentUser() u: AuthUser, @Body() dto: VehicleDto) {
    return this.vehicles.create(u.id, dto);
  }

  @Get('vehicles/:id')
  get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.vehicles.get(u.id, id);
  }

  @Get('vehicles/:id/verification')
  verification(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.vehicles.verification(u.id, id);
  }

  @Patch(['vehicles/:id', 'drivers/vehicles/:id'])
  update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateVehicleDto) {
    return this.vehicles.update(u.id, id, dto);
  }

  @Delete(['vehicles/:id', 'drivers/vehicles/:id'])
  @HttpCode(204)
  async remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.vehicles.remove(u.id, id);
  }

  @Post('vehicles/:id/photos/upload-url')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  photoUploadUrl(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: VehiclePhotoUploadDto) {
    return this.vehicles.createPhotoUpload(u.id, id, dto.contentType);
  }

  @Post('vehicles/:id/photos')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  addPhotos(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AddVehiclePhotosDto) {
    return this.vehicles.addPhotos(u.id, id, dto.storageKeys);
  }

  @Delete('vehicles/:id/photos/:photoId')
  @HttpCode(204)
  async removePhoto(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
  ) {
    await this.vehicles.removePhoto(u.id, id, photoId);
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@AdminRoles('VERIFICATION')
@Controller()
export class AdminVehiclesController {
  constructor(private readonly admin: AdminVehiclesService) {}

  @Get('admin/vehicles/pending')
  pending(@Query() q: PageQuery) {
    return this.admin.pending(q.take ?? 50, q.skip ?? 0);
  }

  @Get('admin/vehicles/:id')
  detail(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.detail(a.id, id);
  }

  @Post('admin/vehicles/:id/documents/:documentId/review')
  @HttpCode(200)
  reviewDocument(
    @CurrentUser() a: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Body() dto: ReviewVehicleDocumentDto,
  ) {
    return this.admin.reviewDocument(a.id, id, documentId, dto);
  }

  @Post('vehicles/:id/verify')
  @HttpCode(200)
  verify(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: VerifyVehicleDto) {
    return this.admin.verify(a.id, id, dto);
  }
}
