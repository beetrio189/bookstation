import { Controller, Get, Header } from '@nestjs/common';
import { Public } from '../../decorators/public.decorator';
import { PublisherFeaturedService } from './publisher-featured.service';

@Controller('publishers')
export class PublisherFeaturedController {
  constructor(
    private readonly publisherFeaturedService: PublisherFeaturedService,
  ) {}

  @Public()
  @Get('featured')
  @Header('Cache-Control', 'public, max-age=300')
  featured() {
    return this.publisherFeaturedService.get();
  }
}
