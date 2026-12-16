import { EventEmitter } from 'node:events'
import type { BusEventName, BusEvents } from '@shared/events'

type Listener<K extends BusEventName> = (payload: BusEvents[K]) => void

/** Typed in-process event bus for main-process modules to talk to each other. */
class EventBus {
  private emitter = new EventEmitter()

  constructor() {
    this.emitter.setMaxListeners(50)
  }

  emit<K extends BusEventName>(event: K, payload: BusEvents[K]): void {
    this.emitter.emit(event, payload)
  }

  /** Subscribe; returns an unsubscribe function. */
  on<K extends BusEventName>(event: K, listener: Listener<K>): () => void {
    this.emitter.on(event, listener)
    return () => this.emitter.off(event, listener)
  }

  once<K extends BusEventName>(event: K, listener: Listener<K>): void {
    this.emitter.once(event, listener)
  }
}

export const bus = new EventBus()
