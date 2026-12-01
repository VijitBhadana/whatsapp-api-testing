import { Controller, MessageEvent, Sse } from '@nestjs/common';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { interval, map, merge, Observable } from 'rxjs';
import { EventsService } from './events.service';

@ApiTags('events')
@ApiSecurity('api-key')
@SkipThrottle()
@Controller('events')
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Sse('stream')
  @ApiOperation({
    summary: 'Server-Sent Events stream of live message / status / webhook events',
  })
  stream(): Observable<MessageEvent> {
    const heartbeat$ = interval(25_000).pipe(
      map(() => ({ data: { type: 'ping', at: new Date().toISOString() } })),
    );
    const events$ = this.events.stream$.pipe(map((event) => ({ data: event })));
    return merge(events$, heartbeat$);
  }
}
