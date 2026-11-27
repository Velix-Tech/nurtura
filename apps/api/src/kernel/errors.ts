import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ZodError, type ZodSchema } from 'zod';

/** A domain error rendered as RFC 9457 problem+json with a stable machine code. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly title: string,
    readonly detail?: string,
  ) {
    super(detail ?? title);
  }
}

export const notFound = () => new AppError(404, 'not_found', 'Not found');
export const unauthorized = () => new AppError(401, 'auth.unauthenticated', 'Sign in required');
export const forbidden = (detail?: string) => new AppError(403, 'forbidden', 'Not allowed', detail);

/** Parse untrusted input at the trust boundary; failures become 422 problem responses. */
export function parse<T>(schema: ZodSchema<T>, input: unknown): T {
  return schema.parse(input);
}

@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly log = new Logger('Problem');

  catch(error: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const reply = http.getResponse<FastifyReply>();
    const req = http.getRequest<FastifyRequest>();
    const base = { type: 'about:blank', requestId: String(req.id) };

    let body: Record<string, unknown>;
    if (error instanceof AppError) {
      body = { ...base, status: error.status, code: error.code, title: error.title, detail: error.detail };
    } else if (error instanceof ZodError) {
      body = {
        ...base,
        status: 422,
        code: 'validation_failed',
        title: 'Some fields need attention',
        errors: error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      };
    } else if (error instanceof HttpException) {
      const status = error.getStatus();
      body = { ...base, status, code: status === 404 ? 'not_found' : `http_${status}`, title: error.message };
    } else {
      this.log.error(error instanceof Error ? error.stack : String(error), `request ${req.id}`);
      body = { ...base, status: 500, code: 'internal_error', title: 'Something went wrong' };
    }
    void reply.status(body.status as number).header('content-type', 'application/problem+json').send(body);
  }
}
