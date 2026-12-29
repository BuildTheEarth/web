import { ApplicationQuestionType } from '@repo/db'

/** Longest text answer when the question does not set its own limit. */
const DEFAULT_TEXT_LENGTH = 200

const MINECRAFT_NAME = /^[a-zA-Z0-9_]{3,16}$/

interface Question {
	type: ApplicationQuestionType
	required: boolean
	additionalData: unknown
}

interface QuestionOptions {
	length?: number
	min?: number
	max?: number
	maxSelect?: number
	options?: string[]
}

/**
 * Checks an answer by the same rules as the application form of the dashboard.
 * @param question The question that was answered.
 * @param answer The answer, without surrounding spaces. Empty when there is none.
 * @returns What is wrong with the answer, or undefined when it is fine.
 */
export function validateAnswer(question: Question, answer: string): string | undefined {
	const options = (question.additionalData ?? {}) as QuestionOptions

	if (answer === '') {
		return question.required ? 'This field is required' : undefined
	}

	switch (question.type) {
		case ApplicationQuestionType.CHECKBOX:
			return validateCheckbox(question.required, answer)
		case ApplicationQuestionType.DROPDOWN:
			return validateSelection(question.required, answer, options)
		case ApplicationQuestionType.SHORT_INPUT:
		case ApplicationQuestionType.LONG_INPUT: {
			const max = options.length || DEFAULT_TEXT_LENGTH
			return answer.length > max ? `Text is too long, please reduce it to ${max} characters` : undefined
		}
		case ApplicationQuestionType.URL:
			return isWebAddress(answer) ? undefined : 'Not a valid URL'
		case ApplicationQuestionType.MINECRAFT:
			return MINECRAFT_NAME.test(answer) ? undefined : 'Not a valid Minecraft name'
		case ApplicationQuestionType.SLIDER:
			return validateNumber(answer, options)
		default:
			return undefined
	}
}

function validateCheckbox(required: boolean, answer: string) {
	if (answer !== 'true' && answer !== 'false') {
		return 'Has to be true or false'
	}

	return required && answer !== 'true' ? 'This field is required' : undefined
}

function validateSelection(required: boolean, answer: string, { options, maxSelect }: QuestionOptions) {
	let selected: unknown

	try {
		selected = JSON.parse(answer)
	} catch {
		return 'Has to be a JSON list of the selected options'
	}

	if (!Array.isArray(selected) || selected.some((option) => typeof option !== 'string')) {
		return 'Has to be a JSON list of the selected options'
	}

	if (required && selected.length === 0) {
		return 'This field is required'
	}

	if (Array.isArray(options) && selected.some((option: string) => !options.includes(option))) {
		return 'Not one of the available options'
	}

	return maxSelect && selected.length > maxSelect ? `Please select at most ${maxSelect} options` : undefined
}

function validateNumber(answer: string, { min, max }: QuestionOptions) {
	const value = Number(answer)

	if (!Number.isFinite(value)) {
		return 'Not a valid number'
	}

	if (typeof min === 'number' && value < min) {
		return `Value must be at least ${min}`
	}

	return typeof max === 'number' && value > max ? `Value must be at most ${max}` : undefined
}

function isWebAddress(answer: string) {
	const url = URL.canParse(answer) ? new URL(answer) : undefined

	return Boolean(url && ['http:', 'https:'].includes(url.protocol) && url.hostname.includes('.'))
}
