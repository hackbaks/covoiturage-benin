import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { DRIVER_DOCUMENTS } from '../legal/legal.constants';
import { LegalGuard, RequireLegal } from '../legal/legal.guard';
import { RegisterDocumentDto, UploadUrlDto, VehicleDto } from './drivers.dto';
import { DriversService } from './drivers.service';
import { PartialType } from '@nestjs/swagger';

class UpdateVehicleDto extends PartialType(VehicleDto) {}

@ApiTags('drivers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class DriversController {
  constructor(private readonly drivers: DriversService) {}

  @Post('drivers/apply')
  @HttpCode(200)
  @RequireLegal(...DRIVER_DOCUMENTS)
  @UseGuards(LegalGuard)
  apply(@CurrentUser() u: AuthUser) {
    return this.drivers.apply(u.id);
  }

  @Get('drivers/me')
  me(@CurrentUser() u: AuthUser) {
    return this.drivers.me(u.id);
  }

  @Post('drivers/documents/upload-url')
  @HttpCode(200)
  uploadUrl(@CurrentUser() u: AuthUser, @Body() dto: UploadUrlDto) {
    return this.drivers.createUploadUrl(u.id, dto.contentType);
  }

  @Post('drivers/documents')
  registerDocument(@CurrentUser() u: AuthUser, @Body() dto: RegisterDocumentDto) {
    return this.drivers.registerDocument(u.id, dto);
  }

  @Get('vehicles')
  listVehicles(@CurrentUser() u: AuthUser) {
    return this.drivers.listVehicles(u.id);
  }

  @Post('vehicles')
  createVehicle(@CurrentUser() u: AuthUser, @Body() dto: VehicleDto) {
    return this.drivers.createVehicle(u.id, dto);
  }

  @Patch('vehicles/:id')
  updateVehicle(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateVehicleDto) {
    return this.drivers.updateVehicle(u.id, id, dto);
  }

  @Delete('vehicles/:id')
  @HttpCode(204)
  async deleteVehicle(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.drivers.deleteVehicle(u.id, id);
  }
}
