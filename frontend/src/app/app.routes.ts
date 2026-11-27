import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { ClaimsDashboardComponent } from './pages/claims-dashboard/claims-dashboard.component';
import { ClaimUploadComponent } from './pages/claim-upload/claim-upload.component';
import { ClaimDetailComponent } from './pages/claim-detail/claim-detail.component';
import { ReviewerWorkbenchComponent } from './pages/reviewer-workbench/reviewer-workbench.component';
import { RoleService } from './services/role.service';
import { ToastService } from './services/toast.service';

const reviewerAccessGuard: CanActivateFn = () => {
  const roles = inject(RoleService);
  const toast = inject(ToastService);
  const router = inject(Router);

  if (roles.canAccessReviewerWorkbench()) {
    return true;
  }

  toast.show(
    'Reviewer Workbench Restricted',
    'Switch to Insurer Adjudicator (Alt+1) or Hospital TPA Desk (Alt+2) to inspect workbench reviews.',
    'amber'
  );
  return router.createUrlTree(['/claims']);
};

export const routes: Routes = [
  { path: '', redirectTo: 'claims', pathMatch: 'full' },
  { path: 'claims', component: ClaimsDashboardComponent },
  { path: 'upload', component: ClaimUploadComponent },
  { path: 'claims/:id', component: ClaimDetailComponent },
  { path: 'reviewer', component: ReviewerWorkbenchComponent, canActivate: [reviewerAccessGuard] },
  { path: '**', redirectTo: 'claims' }
];
