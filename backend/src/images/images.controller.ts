import { Controller, Get, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GetImagesDto } from './dto/get-images.dto';
import { ImageItem } from './entities/image.entity';
import { ImagesService } from './images.service';

@Controller('images')
export class ImagesController {
  constructor(
    private readonly imagesService: ImagesService,
    private readonly configService: ConfigService,
  ) { }

  // GET /images?page=1&perPage=20&filter=keyword_x
  @Get()
  async getImages(@Query() query: GetImagesDto): Promise<ImageItem[]> {
    const { page = 1, perPage = 20, filter } = query;
    const filters = filter ? filter.split(',') : [];

    const apiDelay = this.configService.get<number>('API_DELAY', 0);

    if (apiDelay > 0) {
      await new Promise((resolve) => setTimeout(resolve, apiDelay));
    }

    return this.imagesService.findAll(page, perPage, filters);
  }
}
