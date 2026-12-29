import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { ArrayMaxSize, IsArray, IsBoolean, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator'
import { IsOptionalNotNull } from 'src/common/decorators/validation.decorator'

/** Upper bound on the answers of one application. */
export const MAX_ANSWERS = 200

export class AnswerDto {
	@ApiProperty({ example: '00000000-0000-0000-0000-000000000000', description: 'The ID of the question.' })
	@IsUUID()
	questionId: string

	@ApiProperty({
		example: 'I have been building for three years.',
		description:
			'The answer as text. CHECKBOX: "true" or "false". DROPDOWN: a JSON list of the selected options, such as ["a"]. SLIDER: a number.',
	})
	@IsString()
	@MaxLength(10_000)
	answer: string
}

export class CreateUserApplicationDto {
	@ApiProperty({
		example: '00000000-0000-0000-0000-000000000000',
		description: 'The ID of the build team to apply to.',
	})
	@IsUUID()
	teamId: string

	@ApiPropertyOptional({ example: false, description: 'Whether to apply as a trial builder, if the team allows it.' })
	@IsBoolean()
	@IsOptionalNotNull()
	trial?: boolean

	@ApiPropertyOptional({
		type: [AnswerDto],
		description:
			'The answers to the questions of the team, which GET /{teamId}/applications/questions lists. Questions of the type TEXT and questions with a negative sort take no answer.',
	})
	@IsArray()
	@ArrayMaxSize(MAX_ANSWERS)
	@ValidateNested({ each: true })
	@Type(() => AnswerDto)
	@IsOptionalNotNull()
	answers?: AnswerDto[]
}
