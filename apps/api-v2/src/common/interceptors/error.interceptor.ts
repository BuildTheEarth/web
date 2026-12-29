import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { AbstractHttpAdapter } from '@nestjs/core';

/**
 * Whether an error was raised by a middleware because of the request itself, such as
 * the body parser refusing a body that is too large. Those follow the `http-errors`
 * convention, where `expose` marks the message as safe to send.
 */
function isClientError(exception: unknown): exception is Error & { status: number } {
	const { status, expose } = (exception ?? {}) as { status?: unknown; expose?: unknown };

	return exception instanceof Error && expose === true && typeof status === 'number' && status >= 400 && status < 500;
}

/**
 * Global exception filter that handles all unhandled exceptions in the application.
 * It formats the error response and logs the error details in case of non-HTTP exceptions.
 *
 * The message of an unexpected error is only logged, never sent: a database error
 * names columns, constraints and file paths that are none of the caller's business.
 */
@Catch()
export class ExceptionsFilter implements ExceptionFilter {
	private readonly logger = new Logger(ExceptionsFilter.name);

	constructor(private readonly httpAdapter: AbstractHttpAdapter) {}

	catch(exception: unknown, host: ArgumentsHost): void {
		const httpAdapter = this.httpAdapter;

		const ctx = host.switchToHttp();
		const request = ctx.getRequest<Request>();
		const response = ctx.getResponse<Response>();

		const httpStatus =
			exception instanceof HttpException
				? exception.getStatus()
				: isClientError(exception)
					? exception.status
					: HttpStatus.INTERNAL_SERVER_ERROR;

		let message: string = 'Internal Server Error';
		let error: string = 'InternalServerError';
		if (exception instanceof HttpException) {
			const responseObj = exception.getResponse();
			if (typeof responseObj === 'object' && responseObj !== null && 'message' in responseObj) {
				const msg = (responseObj as { message?: string | string[] }).message;
				message = Array.isArray(msg) ? msg.join(', ') : (msg ?? exception.message);
			} else {
				message = exception.message;
			}

			if (typeof responseObj === 'object' && responseObj !== null && 'error' in responseObj) {
				error = (responseObj as { error?: string }).error ?? exception.name;
			} else {
				error = exception.name;
			}
		} else if (isClientError(exception)) {
			message = exception.message;
			error = exception.name;
		}

		const errorResponse = {
			status: httpStatus,
			timestamp: new Date().toISOString(),
			path: request.url,
			error: error,
			message: Array.isArray(message) ? message.join(', ') : message,
		};

		// Log the error

		if (httpStatus >= 500 && !(exception instanceof HttpException)) {
			const reason = exception instanceof Error ? exception.message : String(exception);
			this.logger.error(`Unhandled Error {${request.url}, ${request.method}}: ${reason}`);
			this.logger.debug(exception instanceof Error ? exception.stack : undefined);
		}

		httpAdapter.reply(response, errorResponse, httpStatus);
	}
}
