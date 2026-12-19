import { Body, Controller, Delete } from '@nestjs/common';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { IdParam } from '../../decorators/id-param.decorator';
import { Roles } from '../../decorators/roles.decorator';
import { RoleCode } from '../../utils/enums/role-code.enum';
import type { AuthUser } from '../../utils/types/auth-user';
import { AdminReviewsService } from './admin-reviews.service';
import { DeleteReviewDto } from './dto/delete-review.dto';

@Roles(RoleCode.MODERATOR)
@Controller('admin/reviews')
export class AdminReviewsController {
  constructor(private readonly reviewsService: AdminReviewsService) {}

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: DeleteReviewDto,
  ) {
    return this.reviewsService.remove(user.id, id, dto);
  }
}
