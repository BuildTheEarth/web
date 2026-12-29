import { ApiProperty, OmitType } from '@nestjs/swagger'
import { ApplicationQuestionType } from '@repo/db'
import { ApplicationDto } from 'src/sections/applications/dto/application.dto'

export class UserApplicationTeamDto {
	@ApiProperty({ example: '00000000-0000-0000-0000-000000000000', description: 'The unique ID of the build team.' })
	id: string

	@ApiProperty({ example: 'Build Team Name', description: 'The name of the build team.' })
	name: string

	@ApiProperty({ example: 'build-team-slug', description: 'The slug of the build team.' })
	slug: string

	@ApiProperty({ example: 'https://example.com/icon.png', description: 'The icon of the build team.' })
	icon: string
}

/** An application as its applicant sees it, which does not tell who reviewed it. */
export class UserApplicationDto extends OmitType(ApplicationDto, ['reviewerId'] as const) {
	@ApiProperty({ type: UserApplicationTeamDto, description: 'The build team the application is for.' })
	buildteam: UserApplicationTeamDto
}

export class UserApplicationQuestionDto {
	@ApiProperty({ example: '00000000-0000-0000-0000-000000000000', description: 'The unique ID of the question.' })
	id: string

	@ApiProperty({ example: 'What is your experience?', description: 'The question.' })
	title: string

	@ApiProperty({ enum: ApplicationQuestionType, example: ApplicationQuestionType.LONG_INPUT })
	type: ApplicationQuestionType
}

export class UserApplicationAnswerDto {
	@ApiProperty({ example: 'I have been building for three years.', description: 'The answer of the user.' })
	answer: string

	@ApiProperty({ type: UserApplicationQuestionDto, description: 'The question that was answered.' })
	question: UserApplicationQuestionDto
}

export class UserApplicationDetailsDto extends UserApplicationDto {
	@ApiProperty({ type: [UserApplicationAnswerDto], description: 'The answers of the user.' })
	ApplicationAnswer: UserApplicationAnswerDto[]
}
