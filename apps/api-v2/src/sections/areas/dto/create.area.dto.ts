import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
	ArrayMaxSize,
	ArrayMinSize,
	IsArray,
	IsBoolean,
	IsInt,
	IsNotEmpty,
	IsOptional,
	IsString,
	IsUUID,
	Max,
	MaxLength,
	Min,
	ValidateNested,
} from 'class-validator';
import { IsOptionalNotNull, MAX_INT } from 'src/common/decorators/validation.decorator';

/** Upper bound on the builders that can be attached to an area in one request. */
export const MAX_BUILDERS = 20;

/**
 * How an area's owner or builder is named.
 *
 * v1 accepted a free-form object and passed it straight to Prisma as a `where`,
 * which let a caller query the user table on any column. The fields are listed
 * explicitly here instead; exactly one has to be given.
 */
export class AreaUserRefDto {
	@ApiPropertyOptional({
		example: '00000000-0000-0000-0000-000000000000',
		description: 'The BuildTheEarth user ID.',
	})
	@IsUUID()
	@IsOptional()
	id?: string;

	@ApiPropertyOptional({
		example: '00000000-0000-0000-0000-000000000000',
		description: 'The Keycloak ID of the user.',
	})
	@IsString()
	@IsNotEmpty()
	@IsOptional()
	ssoId?: string;

	@ApiPropertyOptional({ example: '123456789012345678', description: 'The Discord ID of the user.' })
	@IsString()
	@IsNotEmpty()
	@IsOptional()
	discordId?: string;

	@ApiPropertyOptional({ example: 'Notch', description: 'The Minecraft name of the user.' })
	@IsString()
	@IsNotEmpty()
	@IsOptional()
	minecraft?: string;

	@ApiPropertyOptional({ example: 'notch', description: 'The BuildTheEarth username of the user.' })
	@IsString()
	@IsNotEmpty()
	@IsOptional()
	username?: string;
}

export class CreateAreaDto {
	@ApiProperty({
		type: [String],
		example: ['-73.9857, 40.7484', '-73.9847, 40.7484', '-73.9847, 40.7474', '-73.9857, 40.7474'],
		description:
			'The outline of the area as "lng, lat" points. The ring is closed automatically when the last point does not repeat the first.',
	})
	@IsArray()
	@ArrayMinSize(3)
	@IsString({ each: true })
	area: string[];

	@ApiPropertyOptional({ example: 'Empire State Building', description: 'The name of the area.' })
	@IsString()
	@MaxLength(255)
	@IsOptionalNotNull()
	name?: string;

	@ApiPropertyOptional({ description: 'A longer description of what was built.' })
	@IsString()
	@IsOptional()
	description?: string;

	@ApiPropertyOptional({ example: false, description: 'Whether the build is finished.' })
	@IsBoolean()
	@IsOptionalNotNull()
	finished?: boolean;

	@ApiPropertyOptional({ example: true, description: 'Whether the area is currently being built on.' })
	@IsBoolean()
	@IsOptionalNotNull()
	active?: boolean;

	@ApiPropertyOptional({
		example: 'team-internal-42',
		description: "The ID this area has in the team's own system. Must be unique across all areas.",
	})
	@IsString()
	@IsNotEmpty()
	@MaxLength(255)
	@IsOptional()
	externalId?: string;

	@ApiPropertyOptional({
		example: 12,
		description: 'The number of buildings in the area. Counted from OpenStreetMap in the background when omitted.',
	})
	@IsInt()
	@Min(0)
	@Max(MAX_INT)
	@IsOptionalNotNull()
	buildings?: number;

	@ApiPropertyOptional({
		example: 'New York',
		description: 'The city the area is in. Reverse geocoded in the background when omitted.',
	})
	@IsString()
	@MaxLength(255)
	@IsOptional()
	city?: string;

	@ApiPropertyOptional({ type: AreaUserRefDto, description: 'The user who owns the area.' })
	@ValidateNested()
	@Type(() => AreaUserRefDto)
	@IsOptional()
	owner?: AreaUserRefDto;

	@ApiPropertyOptional({
		type: [AreaUserRefDto],
		description: `The users building on the area. At most ${MAX_BUILDERS}.`,
	})
	@IsArray()
	@ArrayMaxSize(MAX_BUILDERS)
	@ValidateNested({ each: true })
	@Type(() => AreaUserRefDto)
	@IsOptional()
	builders?: AreaUserRefDto[];
}
