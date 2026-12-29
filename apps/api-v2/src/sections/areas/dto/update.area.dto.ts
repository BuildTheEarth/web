import { PartialType } from '@nestjs/swagger';
import { CreateAreaDto } from './create.area.dto';

/**
 * Every field of an area can be updated on its own, so all fields of the create
 * DTO are optional here while keeping their validation rules.
 */
export class UpdateAreaDto extends PartialType(CreateAreaDto, { skipNullProperties: false }) {}
