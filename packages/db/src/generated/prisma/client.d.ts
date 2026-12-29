import * as runtime from '@prisma/client/runtime/client'
import * as $Class from './internal/class.ts'
import * as Prisma from './internal/prismaNamespace.ts'
export * as $Enums from './enums.ts'
export * from './enums.ts'
export declare const PrismaClient: $Class.PrismaClientConstructor
export type PrismaClient<
	LogOpts extends Prisma.LogLevel = never,
	OmitOpts extends Prisma.PrismaClientOptions['omit'] = Prisma.PrismaClientOptions['omit'],
	ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs,
> = $Class.PrismaClient<LogOpts, OmitOpts, ExtArgs>
export { Prisma }
export type User = Prisma.UserModel
export type BuildTeam = Prisma.BuildTeamModel
export type ApplicationQuestion = Prisma.ApplicationQuestionModel
export type Social = Prisma.SocialModel
export type Showcase = Prisma.ShowcaseModel
export type UserPermission = Prisma.UserPermissionModel
export type MinecraftVerifications = Prisma.MinecraftVerificationsModel
export type Permisision = Prisma.PermisisionModel
export type FAQQuestion = Prisma.FAQQuestionModel
export type Contact = Prisma.ContactModel
export type Claim = Prisma.ClaimModel
export type Application = Prisma.ApplicationModel
export type ApplicationAnswer = Prisma.ApplicationAnswerModel
export type ApplicationResponseTemplate = Prisma.ApplicationResponseTemplateModel
export type Upload = Prisma.UploadModel
export type CalendarEvent = Prisma.CalendarEventModel
export type JsonStore = Prisma.JsonStoreModel
