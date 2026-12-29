import { PartialType } from '@nestjs/swagger'
import { UserAreaDto } from './create.user-area.dto'

export class UpdateUserAreaDto extends PartialType(UserAreaDto, { skipNullProperties: false }) {}
