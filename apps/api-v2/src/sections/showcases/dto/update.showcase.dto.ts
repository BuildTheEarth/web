import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';
import { IsOptionalNotNull, IsTimestamp } from 'src/common/decorators/validation.decorator';

export class UpdateShowcaseDto {
	@ApiPropertyOptional({
		description: 'The title of the showcase.',
		example: 'Empire State Building',
	})
	@IsString()
	@IsNotEmpty()
	@MaxLength(255)
	@IsOptionalNotNull()
	title?: string;

	@ApiPropertyOptional({
		description: 'The city the showcase was built in.',
		example: 'New York',
	})
	@IsString()
	@MaxLength(255)
	@IsOptionalNotNull()
	city?: string;

	@ApiPropertyOptional({
		description: 'The timestamp when the showcase was created.',
		example: '2025-04-19T16:45:18.767Z',
	})
	@IsTimestamp()
	@IsOptionalNotNull()
	createdAt?: string;

	@ApiPropertyOptional({
		description: 'An existing upload to replace the image of this showcase with.',
		example: '00000000-0000-0000-0000-000000000000',
	})
	@IsUUID()
	@IsOptionalNotNull()
	uploadId?: string;
}
