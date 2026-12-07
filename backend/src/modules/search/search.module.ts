import { Module } from '@nestjs/common';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';

// Tìm kiếm công khai: ô gợi ý ở header + trang kết quả (sách, nhà xuất bản)
@Module({
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
