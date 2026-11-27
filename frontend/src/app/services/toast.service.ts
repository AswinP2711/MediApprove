import { Injectable, signal } from '@angular/core';

export type ToastTone = 'teal' | 'emerald' | 'sky' | 'amber' | 'rose';

export interface ToastItem {
  id: number;
  title: string;
  detail?: string;
  tone: ToastTone;
  paused?: boolean;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();

  readonly toasts = signal<ToastItem[]>([]);

  show(title: string, detail?: string, tone: ToastTone = 'teal', durationMs = 3600): number {
    const id = this.nextId++;
    this.toasts.update(list => [...list.slice(-3), { id, title, detail, tone }]);
    this.scheduleDismiss(id, durationMs);
    return id;
  }

  dismiss(id: number): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    this.toasts.update(list => list.filter(t => t.id !== id));
  }

  pause(id: number): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
  }

  resume(id: number, durationMs = 2200): void {
    this.scheduleDismiss(id, durationMs);
  }

  private scheduleDismiss(id: number, durationMs: number): void {
    const prev = this.timers.get(id);
    if (prev) clearTimeout(prev);
    const timer = setTimeout(() => this.dismiss(id), durationMs);
    this.timers.set(id, timer);
  }
}
