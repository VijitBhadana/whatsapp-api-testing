import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Marks a route as not requiring the `x-api-key` header (webhook, health). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
