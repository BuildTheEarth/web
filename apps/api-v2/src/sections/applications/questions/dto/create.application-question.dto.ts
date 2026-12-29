import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ApplicationQuestionType } from '@repo/db';
import { IsBoolean, IsEnum, IsInt, IsObject, IsString, Max, Min } from 'class-validator';
import { IsOptionalNotNull, MAX_INT } from 'src/common/decorators/validation.decorator';

export class CreateApplicationQuestionDto {
	@ApiProperty({
		example: 'What is your experience?',
		description: 'The question shown to the applicant.',
	})
	@IsString()
	title: string;

	@ApiProperty({
		example: 'Tell us about your past projects and roles.',
		description: 'The additional explanation shown below the title.',
	})
	@IsString()
	subtitle: string;

	@ApiPropertyOptional({
		example: '',
		default: '',
		description: 'The placeholder shown inside the input.',
	})
	@IsOptionalNotNull()
	@IsString()
	placeholder?: string;

	@ApiPropertyOptional({
		example: true,
		default: true,
		description: 'Whether the applicant has to answer this question.',
	})
	@IsOptionalNotNull()
	@IsBoolean()
	required?: boolean;

	@ApiProperty({
		enum: ApplicationQuestionType,
		example: ApplicationQuestionType.TEXT,
		description: 'The input type rendered for this question.',
	})
	@IsEnum(ApplicationQuestionType)
	type: ApplicationQuestionType;

	@ApiProperty({
		example: 'briefcase',
		description: 'The icon shown next to the question.',
	})
	@IsString()
	icon: string;

	@ApiPropertyOptional({
		example: {},
		default: {},
		description: 'Extra dynamic configuration based on the question type.',
	})
	@IsOptionalNotNull()
	@IsObject()
	additionalData?: Record<string, any>;

	@ApiProperty({
		example: 1,
		description: 'The position of this question inside the application form.',
	})
	@IsInt()
	@Min(-MAX_INT)
	@Max(MAX_INT)
	sort: number;

	@ApiPropertyOptional({
		example: false,
		default: false,
		description: 'Whether this question is only asked for trial applications.',
	})
	@IsOptionalNotNull()
	@IsBoolean()
	trial?: boolean;
}
