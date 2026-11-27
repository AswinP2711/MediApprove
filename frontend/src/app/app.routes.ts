import { Routes } from '@angular/router';
import { ClaimsDashboardComponent } from './pages/claims-dashboard/claims-dashboard.component';
import { ClaimUploadComponent } from './pages/claim-upload/claim-upload.component';
import { ClaimDetailComponent } from './pages/claim-detail/claim-detail.component';
import { ReviewerWorkbenchComponent } from './pages/reviewer-workbench/reviewer-workbench.component';

export const routes: Routes = [
  { path: '', redirectTo: 'claims', pathMatch: 'full' },
  { path: 'claims', component: ClaimsDashboardComponent },
  { path: 'upload', component: ClaimUploadComponent },
  { path: 'claims/:id', component: ClaimDetailComponent },
  { path: 'reviewer', component: ReviewerWorkbenchComponent },
  { path: '**', redirectTo: 'claims' }
];
