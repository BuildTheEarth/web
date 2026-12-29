import { applyDecorators } from '@nestjs/common'
import { isISO8601, isRFC3339, ValidateBy, ValidateIf } from 'class-validator'

/** Largest value an integer column can hold. */
export const MAX_INT = 2_147_483_647

/**
 * Lets a field be left out, but not be null.
 *
 * `@IsOptional()` skips every other check for null as well, so on a column that is
 * not nullable the null would only be refused by the database.
 */
export function IsOptionalNotNull() {
	return applyDecorators(ValidateIf((_, value) => value !== undefined))
}

/**
 * Accepts a full timestamp with a time zone, which is what the database driver
 * needs. `@IsISO8601()` also lets a date without a time through.
 */
export function IsTimestamp() {
	return ValidateBy({
		name: 'isTimestamp',
		validator: {
			validate: (value: unknown) =>
				typeof value === 'string' && value.includes('T') && isRFC3339(value) && isISO8601(value, { strict: true }),
			defaultMessage: () => '$property must be a timestamp such as 2025-04-19T16:45:18.767Z',
		},
	})
}
