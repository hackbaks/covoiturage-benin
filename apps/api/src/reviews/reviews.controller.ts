import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminRoles, RolesGuard } from '../auth/roles.guard';
import { CreateReviewDto, ModerateReviewDto, ReportReviewDto } from './reviews.dto';
import { ReviewsService } from './reviews.service';

@ApiTags('reviews')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Post('bookings/:id/review')
  create(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateReviewDto) {
    return this.reviews.create(u.id, id, dto);
  }

  @Get('users/:id/reputation')
  reputation(@Param('id', ParseUUIDPipe) id: string) {
    return this.reviews.reputation(id);
  }

  @Post('reviews/:id/report')
  @HttpCode(200)
  report(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReportReviewDto) {
    return this.reviews.report(u.id, id, dto.reason);
  }

  @Get('admin/reviews/pending')
  @UseGuards(RolesGuard)
  @AdminRoles('MODERATION')
  pending() {
    return this.reviews.pendingComments();
  }

  @Post('admin/reviews/:id/moderate')
  @HttpCode(200)
  @UseGuards(RolesGuard)
  @AdminRoles('MODERATION')
  moderate(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ModerateReviewDto) {
    return this.reviews.moderate(admin.id, id, dto.approve);
  }
}
