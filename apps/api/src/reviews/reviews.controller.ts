import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminRoles, RolesGuard } from '../auth/roles.guard';
import { CreateReviewDto, DeleteReviewDto, DisputeReviewDto, ModerateReviewDto, RatingsQueryDto, ReportReviewDto } from './reviews.dto';
import { ReviewsService } from './reviews.service';

@ApiTags('reviews')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Post('bookings/:id/review')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  create(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateReviewDto) {
    return this.reviews.create(u.id, id, dto);
  }

  @Get('users/:id/reputation')
  reputation(@Param('id', ParseUUIDPipe) id: string) {
    return this.reviews.reputation(id);
  }

  @Get('users/:id/ratings')
  ratings(@Param('id', ParseUUIDPipe) id: string, @Query() q: RatingsQueryDto) {
    return this.reviews.listForUser(id, q.take, q.skip);
  }

  @Get('users/:id/rating-summary')
  summary(@Param('id', ParseUUIDPipe) id: string) {
    return this.reviews.summary(id);
  }

  @Post('ratings/:id/dispute')
  @HttpCode(200)
  dispute(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DisputeReviewDto) {
    return this.reviews.dispute(u.id, id, dto.reason);
  }

  @Delete('ratings/:id')
  @UseGuards(RolesGuard)
  @AdminRoles('MODERATION')
  remove(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DeleteReviewDto) {
    return this.reviews.adminRemove(admin.id, id, dto.reason);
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
