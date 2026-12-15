import { Body, Controller, Get, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { CreateQuoteRequestDto, UpdateQuoteRequestDto } from './quote-request.dto';
import { QuotesService } from './quotes.service';

@Controller('quotes')
export class QuotesController {
  constructor(private quotesService: QuotesService) {}

  // Público — formulário "Pedir orçamento" (rate limit estrito, ver throttle.config.ts)
  @Post()
  @HttpCode(200)
  create(@Body() body: CreateQuoteRequestDto) {
    return this.quotesService.create(body);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  findAll() {
    return this.quotesService.findAll();
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  update(@Param('id') id: string, @Body() body: UpdateQuoteRequestDto) {
    return this.quotesService.updateStatus(id, body);
  }
}
