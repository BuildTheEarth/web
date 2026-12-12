import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@repo/db';

/**
 * PrismaService is a wrapper around PrismaClient that handles connection management.
 * It implements OnModuleInit to connect to the database when the module is initialized.
 * Prisma 7 needs a driver adapter, the connection string is read from DATABASE_URL.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
	constructor() {
		super({
			adapter: new PrismaPg({
				connectionString: process.env.DATABASE_URL,
			}),
		});
	}

	async onModuleInit() {
		await this.$connect();
	}
}
