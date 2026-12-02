import { Controller, Get, Query } from '@nestjs/common';
import { ReviewsService } from './reviews.service';

@Controller('reviews')
export class ReviewsController {
  constructor(private reviews: ReviewsService) {}

  // Público: nota e reviews do Perfil da Empresa Google ({ reviews: null } se indisponível)
  @Get('google')
  async google(@Query('lang') lang?: string) {
    return { reviews: await this.reviews.getGoogleReviews(ReviewsService.language(lang)) };
  }
}
