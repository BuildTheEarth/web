/**
 * Jest stand-in for `@repo/db`.
 *
 * The real package is ESM only (and its generated client uses `import.meta`), which Jest's
 * CommonJS runtime can't load. The specs only need the enums, the error class and a
 * constructable `PrismaClient`, all of which they mock the real behaviour of anyway.
 */
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library'

export { ApplicationQuestionType, ApplicationStatus } from '../../../../packages/db/src/generated/prisma/enums'

export class PrismaClient {
	constructor(_options?: unknown) {}
	async $connect() {}
	async $disconnect() {}
}

export const Prisma = {
	PrismaClientKnownRequestError,
	SortOrder: { asc: 'asc', desc: 'desc' } as const,
}
