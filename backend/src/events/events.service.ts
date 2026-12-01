import { Injectable } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';

export type LiveEventType = 'message.created' | 'message.updated' | 'webhook.received';

export interface LiveEvent<T = unknown> {
  type: LiveEventType;
  payload: T;
  at: string;
}

/**
 * In-process pub/sub used to push changes (new messages, delivery status
 * updates, raw webhook deliveries) to connected dashboards via SSE.
 */
@Injectable()
export class EventsService {
  private readonly subject = new Subject<LiveEvent>();

  emit<T>(type: LiveEventType, payload: T): void {
    this.subject.next({ type, payload, at: new Date().toISOString() });
  }

  get stream$(): Observable<LiveEvent> {
    return this.subject.asObservable();
  }
}
