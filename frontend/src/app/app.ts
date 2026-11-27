import { Component, ElementRef, HostListener, OnInit, ViewChild, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { RoleService, StakeholderRoleId } from './services/role.service';
import { ToastService, ToastTone } from './services/toast.service';
import { LaunchSplashComponent } from './shared/launch-splash.component';
import { ToastContainerComponent } from './shared/toast-container.component';

const INTRO_SEEN_KEY = 'mediapprove_intro_seen';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, LaunchSplashComponent, ToastContainerComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App implements OnInit {
  readonly roleService = inject(RoleService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  @ViewChild('roleSwitcherRef') roleSwitcherRef?: ElementRef<HTMLElement>;

  readonly menuOpen = signal(false);
  readonly showSplash = signal(false);

  ngOnInit(): void {
    try {
      if (!sessionStorage.getItem(INTRO_SEEN_KEY)) {
        this.showSplash.set(true);
      }
    } catch {
      this.showSplash.set(true);
    }
  }

  onSplashComplete(): void {
    this.showSplash.set(false);
    try {
      sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
      // Ignore storage failures
    }
  }

  toggleMenu(event: Event): void {
    event.stopPropagation();
    this.menuOpen.update(v => !v);
  }

  selectRole(roleId: StakeholderRoleId): void {
    const wasSame = this.roleService.activeRole() === roleId;
    const role = this.roleService.setRole(roleId);
    this.menuOpen.set(false);

    if (wasSame) return;

    const toneMap: Record<StakeholderRoleId, ToastTone> = {
      INSURER_REVIEWER: 'emerald',
      HOSPITAL_DESK: 'sky',
      PATIENT: 'amber'
    };

    this.toast.show(
      `Switched to ${role.label}`,
      `${role.summary} · ${role.permissionDetail}`,
      toneMap[role.id]
    );

    if (role.id === 'PATIENT' && this.router.url.startsWith('/reviewer')) {
      void this.router.navigateByUrl('/claims');
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (!this.menuOpen()) return;
    const target = event.target as Node | null;
    if (target && this.roleSwitcherRef?.nativeElement.contains(target)) {
      return;
    }
    this.menuOpen.set(false);
  }

  @HostListener('window:keydown', ['$event'])
  onGlobalKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.menuOpen()) {
      this.menuOpen.set(false);
      return;
    }

    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === '1') {
      event.preventDefault();
      this.selectRole('INSURER_REVIEWER');
    } else if (event.key === '2') {
      event.preventDefault();
      this.selectRole('HOSPITAL_DESK');
    } else if (event.key === '3') {
      event.preventDefault();
      this.selectRole('PATIENT');
    }
  }
}
