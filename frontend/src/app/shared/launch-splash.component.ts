import { Component, EventEmitter, HostListener, OnDestroy, OnInit, Output, signal } from '@angular/core';

@Component({
  selector: 'app-launch-splash',
  standalone: true,
  template: `
    <div
      class="splash-backdrop"
      [class.exiting]="exiting()"
      role="dialog"
      aria-modal="true"
      aria-label="MediApproveAI system initialization"
    >
      <div class="splash-ambient" aria-hidden="true"></div>

      <div class="splash-center">
        <div class="emblem-stage" aria-hidden="true">
          <div class="scan-ring"></div>
          <div class="emblem-core">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2.5 4.5 5.8v5.7c0 5.1 3.2 9.4 7.5 10.5 4.3-1.1 7.5-5.4 7.5-10.5V5.8L12 2.5Z"/>
              <path d="M9.5 12h5"/>
              <path d="M12 9.5v5"/>
            </svg>
          </div>
        </div>

        <div class="splash-brand">MediApproveAI</div>
        <div class="splash-tag">Cashless Claims, Discharge &amp; Status Copilot</div>

        <ul class="init-checklist" aria-label="Initialization status">
          <li class="init-step" [class.visible]="step() >= 1">
            <span class="step-check" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
                <path d="M20 6 9 17l-5-5"/>
              </svg>
            </span>
            <span>IRDAI Policy Clause Engine Loaded</span>
          </li>
          <li class="init-step" [class.visible]="step() >= 2">
            <span class="step-check" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
                <path d="M20 6 9 17l-5-5"/>
              </svg>
            </span>
            <span>Clinical LOS &amp; Tariff Benchmarks Synced</span>
          </li>
          <li class="init-step" [class.visible]="step() >= 3">
            <span class="step-check" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
                <path d="M20 6 9 17l-5-5"/>
              </svg>
            </span>
            <span>Multimodal Vision &amp; Fraud Copilot Ready</span>
          </li>
        </ul>
      </div>

      <button type="button" class="skip-btn" (click)="skip()">
        <span>Skip</span>
        <kbd>Esc</kbd>
      </button>
    </div>
  `,
  styles: [`
    .splash-backdrop {
      position: fixed;
      inset: 0;
      z-index: 120;
      background: #09111E;
      color: #F8FAFC;
      display: grid;
      place-items: center;
      padding: 24px;
      overflow: hidden;
      will-change: transform, opacity;
      transition:
        transform 420ms cubic-bezier(0.16, 1, 0.3, 1),
        opacity 380ms cubic-bezier(0.16, 1, 0.3, 1);

      &.exiting {
        transform: translateY(-100%) scale(0.985);
        opacity: 0;
        pointer-events: none;
      }
    }

    .splash-ambient {
      position: absolute;
      inset: -20%;
      background:
        radial-gradient(circle 460px at 50% 42%, rgba(13, 148, 136, 0.24), transparent 70%),
        radial-gradient(circle 340px at 56% 52%, rgba(16, 185, 129, 0.14), transparent 68%);
      pointer-events: none;
    }

    .splash-center {
      position: relative;
      z-index: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      max-width: 460px;
      width: 100%;
    }

    .emblem-stage {
      position: relative;
      width: 88px;
      height: 88px;
      display: grid;
      place-items: center;
      margin-bottom: 20px;
      animation: emblemRise 380ms cubic-bezier(0.16, 1, 0.3, 1) both;
    }

    @keyframes emblemRise {
      from {
        opacity: 0;
        transform: scale(0.92) translateY(8px);
      }
      to {
        opacity: 1;
        transform: scale(1) translateY(0);
      }
    }

    .scan-ring {
      position: absolute;
      inset: 0;
      border-radius: 26px;
      padding: 2px;
      background: conic-gradient(
        from 0deg,
        rgba(45, 212, 191, 0) 0deg,
        rgba(45, 212, 191, 0.95) 95deg,
        rgba(16, 185, 129, 0.45) 180deg,
        rgba(45, 212, 191, 0) 300deg
      );
      -webkit-mask:
        linear-gradient(#000 0 0) content-box,
        linear-gradient(#000 0 0);
      -webkit-mask-composite: xor;
      mask-composite: exclude;
      animation: scanSpin 1.3s linear infinite;
    }

    @keyframes scanSpin {
      to {
        transform: rotate(360deg);
      }
    }

    .emblem-core {
      width: 68px;
      height: 68px;
      border-radius: 20px;
      background: linear-gradient(145deg, #0D9488, #10B981);
      display: grid;
      place-items: center;
      color: #FFFFFF;
      box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.18) inset, 0 12px 32px rgba(13, 148, 136, 0.42);

      svg {
        width: 34px;
        height: 34px;
      }
    }

    .splash-brand {
      font-family: var(--font-display);
      font-size: 26px;
      font-weight: 800;
      letter-spacing: -0.025em;
      color: #FFFFFF;
    }

    .splash-tag {
      margin-top: 4px;
      font-size: 13px;
      color: #94A3B8;
    }

    .init-checklist {
      list-style: none;
      margin: 24px 0 0;
      padding: 16px 18px;
      width: 100%;
      border-radius: 16px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(148, 163, 184, 0.16);
      display: flex;
      flex-direction: column;
      gap: 11px;
      text-align: left;
    }

    .init-step {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 13.5px;
      font-weight: 600;
      color: #CBD5E1;
      opacity: 0;
      transform: translateY(6px);
      transition:
        opacity 220ms cubic-bezier(0.16, 1, 0.3, 1),
        transform 220ms cubic-bezier(0.16, 1, 0.3, 1),
        color 220ms cubic-bezier(0.16, 1, 0.3, 1);

      &.visible {
        opacity: 1;
        transform: translateY(0);
        color: #F8FAFC;
      }
    }

    .step-check {
      width: 20px;
      height: 20px;
      border-radius: 999px;
      background: rgba(16, 185, 129, 0.18);
      border: 1px solid rgba(52, 211, 153, 0.45);
      color: #34D399;
      display: grid;
      place-items: center;
      flex-shrink: 0;

      svg {
        width: 12px;
        height: 12px;
      }
    }

    .skip-btn {
      position: fixed;
      right: 24px;
      bottom: 22px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 7px 13px;
      border-radius: 999px;
      border: 1px solid rgba(148, 163, 184, 0.25);
      background: rgba(255, 255, 255, 0.06);
      color: #CBD5E1;
      font-family: var(--font-sans);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: background-color 160ms var(--ease-out), color 160ms var(--ease-out), transform 150ms var(--ease-out);

      kbd {
        font-family: var(--font-mono);
        font-size: 10.5px;
        padding: 1px 6px;
        border-radius: 5px;
        background: rgba(255, 255, 255, 0.1);
        color: #E2E8F0;
      }

      &:hover {
        background: rgba(255, 255, 255, 0.12);
        color: #FFFFFF;
      }

      &:active {
        transform: scale(0.97);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .scan-ring {
        animation: none;
      }
      .splash-backdrop {
        transition: opacity 180ms ease;
      }
      .splash-backdrop.exiting {
        transform: none;
      }
      .init-step {
        transform: none;
      }
    }
  `]
})
export class LaunchSplashComponent implements OnInit, OnDestroy {
  @Output() completed = new EventEmitter<void>();

  readonly step = signal(0);
  readonly exiting = signal(false);

  private readonly timers: ReturnType<typeof setTimeout>[] = [];
  private closed = false;

  ngOnInit(): void {
    const reduced = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      this.step.set(3);
      this.timers.push(setTimeout(() => this.beginExit(), 420));
      return;
    }

    this.timers.push(setTimeout(() => this.step.set(1), 160));
    this.timers.push(setTimeout(() => this.step.set(2), 480));
    this.timers.push(setTimeout(() => this.step.set(3), 800));
    this.timers.push(setTimeout(() => this.beginExit(), 1160));
  }

  ngOnDestroy(): void {
    this.clearTimers();
  }

  @HostListener('window:keydown.escape')
  skip(): void {
    this.beginExit();
  }

  private beginExit(): void {
    if (this.closed) return;
    this.closed = true;
    this.clearTimers();
    this.step.set(3);
    this.exiting.set(true);
    this.timers.push(setTimeout(() => this.completed.emit(), 420));
  }

  private clearTimers(): void {
    for (const t of this.timers) clearTimeout(t);
    this.timers.length = 0;
  }
}
