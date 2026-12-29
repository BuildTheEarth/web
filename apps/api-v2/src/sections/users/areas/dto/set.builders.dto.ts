import { ApiProperty } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { ArrayMaxSize, IsArray, ValidateNested } from 'class-validator'
import { AreaUserRefDto, MAX_BUILDERS } from 'src/sections/areas/dto/create.area.dto'

export class SetBuildersDto {
	@ApiProperty({
		type: [AreaUserRefDto],
		description: `The users building on the area. Replaces the current builders. At most ${MAX_BUILDERS}.`,
	})
	@IsArray()
	@ArrayMaxSize(MAX_BUILDERS)
	@ValidateNested({ each: true })
	@Type(() => AreaUserRefDto)
	builders: AreaUserRefDto[]
}
