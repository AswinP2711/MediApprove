import { Component, inject } from '@angular/core';
import { ToastService } from '../services/toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  template: `
    <div class="toast-stack" aria-live="polite" aria-atomic="false">
      @for (toast of toastService.toasts(); track toast.id) {
        <div
          class="toast-card"
          [class]="'toast-' + toast.tone"
          role="status"
          (mouseenter)="toastService.pause(toast.id)"
          (mouseleave)="toastService.resume(toast.id)"
        >
          <span class="toast-icon" aria-hidden="true">
            @if (toast.tone === 'rose') {
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>
              </svg>
            } @else if (toast.tone === 'amber') {
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/>
                <path d="M12 9v4"/><path d="M12 17h.01"/>
              </svg>
            } @else {
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>
              </svg>
            }
          </span>
          <div class="toast-copy">
            <div class="toast-title">{{ toast.title }}</div>
            @if (toast.detail) {
              <div class="toast-detail">{{ toast.detail }}</div>
            }
          </div>
          <button
            type="button"
            class="toast-close"
            (click)="toastService.dismiss(toast.id)"
            aria-label="Dismiss notification"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
              <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
            </svg>
          </button>
        </div>
      }
    </div>
  `,
  styles: [`
    .toast-stack {
      position: fixed;
      right: 22px;
      bottom: 22px;
      z-index: 90;
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-width: 390px;
      width: calc(100vw - 32px);
      pointer-events: none;
    }

    .toast-card {
      pointer-events: auto;
      display: flex;
      align-items: flex-start;
      gap: 11px;
      padding: 13px 14px;
      border-radius: 14px;
      background: rgba(9, 17, 30, 0.96);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid rgba(148, 163, 184, 0.22);
      color: #F8FAFC;
      box-shadow: 0 12px 32px -6px rgba(9, 17, 30, 0.42), 0 2px 8px rgba(9, 17, 30, 0.18);
      animation: toastSlideIn 280ms var(--ease-out) both;
      transform-origin: bottom right;
    }

    @keyframes toastSlideIn {
      from {
        opacity: 0;
        transform: translateY(14px) scale(0.96);
      }
      to {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }

    .toast-icon {
      width: 28px;
      height: 28px;
      border-radius: 9px;
      display: grid;
      place-items: center;
      flex-shrink: 0;
      margin-top: 1px;

      svg {
        width: 15px;
        height: 15px;
      }
    }

    .toast-teal .toast-icon,
    .toast-emerald .toast-icon {
      background: rgba(16, 185, 129, 0.18);
      color: #34D399;
    }

    .toast-sky .toast-icon {
      background: rgba(56, 189, 248, 0.18);
      color: #38BDF8;
    }

    .toast-amber .toast-icon {
      background: rgba(245, 158, 11, 0.18);
      color: #FBBF24;
    }

    .toast-rose .toast-icon {
      background: rgba(244, 63, 94, 0.18);
      color: #FB7185;
    }

    .toast-copy {
      flex: 1;
      min-width: 0;
    }

    .toast-title {
      font-size: 13px;
      font-weight: 700;
      line-height: 1.3;
      color: #FFFFFF;
    }

    .toast-detail {
      margin-top: 2px;
      font-size: 12px;
      line-height: 1.4;
      color: #CBD5E1;
    }

    .toast-close {
      border: none;
      background: transparent;
      color: #94A3B8;
      width: 24px;
      height: 24px;
      border-radius: 7px;
      display: grid;
      place-items: center;
      cursor: pointer;
      flex-shrink: 0;
      transition: background-color 150ms var(--ease-out), color 150ms var(--ease-out), transform 140ms var(--ease-out);

      svg {
        width: 14px;
        height: 14px;
      }

      &:hover {
        background: rgba(255, 255, 255, 0.1);
        color: #FFFFFF;
      }

      &:active {
        transform: scale(0.95);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .toast-card {
        animation: toastFadeOnly 180ms ease both;
      }
      @keyframes toastFadeOnly {
        from { opacity: 0; }
        to { opacity: 1; }
      }
    }
  `]
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);
}
