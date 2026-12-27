/**
 * Every /admin route, behind one lazy boundary.
 *
 * WHY A SINGLE MODULE. The guard and the layout are needed by every admin screen, so
 * importing them from App.tsx would pull them — and their icon and nav dependencies —
 * into the main bundle that every student downloads. Routing the whole area through one
 * lazily-loaded component keeps all of it in an `/admin` chunk that is fetched only when
 * someone navigates here.
 *
 * /admin/login sits OUTSIDE AdminGuard for the obvious reason: the guard redirects
 * unauthenticated visitors to it, and a login page behind its own auth check is a loop.
 */
import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AdminGuard } from './shell/AdminGuard';
import { AdminLayout } from './shell/AdminLayout';
import { titleForPath } from './shell/adminNav';

const AdminLogin = lazy(() => import('./AdminLogin'));
const AdminDashboard = lazy(() => import('./AdminDashboard'));
const AdminStudents = lazy(() => import('./AdminStudents'));
const AdminStudentProfile = lazy(() => import('./AdminStudentProfile'));
const AdminQuotas = lazy(() => import('./AdminQuotas'));
const AdminPerformance = lazy(() => import('./AdminPerformance'));
const AdminEngagement = lazy(() => import('./AdminEngagement'));
const AdminRevenue = lazy(() => import('./AdminRevenue'));
const AdminPayments = lazy(() => import('./AdminPayments'));
const AdminSubscriptions = lazy(() => import('./AdminSubscriptions'));
const AdminUsageDetail = lazy(() => import('./AdminUsageDetail'));
const AdminErrors = lazy(() => import('./AdminErrors'));
const AdminAlerts = lazy(() => import('./AdminAlerts'));
const AdminAuditLog = lazy(() => import('./AdminAuditLog'));
const AdminSettings = lazy(() => import('./AdminSettings'));
const AutomationDashboard = lazy(() => import('./AutomationDashboard'));
const AutomationStudio = lazy(() => import('./AutomationStudio'));
const ExecutionDetail = lazy(() => import('./ExecutionDetail'));
const ContentPipeline = lazy(() => import('../ContentPipeline'));

function Loading() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center">
      <span className="w-7 h-7 rounded-full border-2 border-slate-200 dark:border-white/10 border-t-[#8FAE2B] animate-spin" />
    </div>
  );
}

/** Wraps a page in the guard + shell, so each route declaration stays one line. */
function Screen({
  path,
  children,
  allowedRoles,
}: {
  path: string;
  children: React.ReactNode;
  allowedRoles?: readonly import('./shell/adminRoles').AdminRole[];
}) {
  return (
    <AdminGuard allowedRoles={allowedRoles}>
      <AdminLayout title={titleForPath(path)}>
        <Suspense fallback={<Loading />}>{children}</Suspense>
      </AdminLayout>
    </AdminGuard>
  );
}

export default function AdminRoutes() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="login" element={<AdminLogin />} />
        <Route index element={<Screen path=""><AdminDashboard /></Screen>} />
        <Route path="students" element={<Screen path="students"><AdminStudents /></Screen>} />
        <Route path="students/:id" element={<Screen path="students"><AdminStudentProfile /></Screen>} />
        <Route path="quotas" element={<Screen path="quotas"><AdminQuotas /></Screen>} />
        <Route path="performance" element={<Screen path="performance"><AdminPerformance /></Screen>} />
        <Route path="engagement" element={<Screen path="engagement"><AdminEngagement /></Screen>} />
        <Route path="billing" element={<Screen path="billing"><AdminRevenue /></Screen>} />
        <Route path="billing/payments" element={<Screen path="billing/payments"><AdminPayments /></Screen>} />
        <Route path="billing/subscriptions" element={<Screen path="billing/subscriptions"><AdminSubscriptions /></Screen>} />
        {/*
          One component, five routes: adminNav.ts gives each usage metric its own literal
          path (rather than a single usage/:metric route) so the sidebar and titleForPath
          stay simple flat lookups, matching every other entry in ADMIN_NAV.
        */}
        <Route path="usage/chat" element={<Screen path="usage/chat"><AdminUsageDetail metric="chatMessages" /></Screen>} />
        <Route path="usage/voice" element={<Screen path="usage/voice"><AdminUsageDetail metric="voiceSeconds" /></Screen>} />
        <Route path="usage/documents" element={<Screen path="usage/documents"><AdminUsageDetail metric="documentsUploaded" /></Screen>} />
        <Route path="usage/podcasts" element={<Screen path="usage/podcasts"><AdminUsageDetail metric="podcastsGenerated" /></Screen>} />
        <Route path="usage/tests" element={<Screen path="usage/tests"><AdminUsageDetail metric="mockTestsGenerated" /></Screen>} />
        <Route path="errors" element={<Screen path="errors"><AdminErrors /></Screen>} />
        <Route path="alerts" element={<Screen path="alerts"><AdminAlerts /></Screen>} />
        <Route path="audit" element={<Screen path="audit"><AdminAuditLog /></Screen>} />
        <Route path="settings" element={<Screen path="settings"><AdminSettings /></Screen>} />
        {/* Automation Studio: strictly super_admin | admin (matches backend requireElevatedAdmin). */}
        <Route path="automations" element={<Screen path="automations" allowedRoles={['super_admin', 'admin']}><AutomationDashboard /></Screen>} />
        <Route path="automations/:id" element={<Screen path="automations" allowedRoles={['super_admin', 'admin']}><AutomationStudio /></Screen>} />
        <Route path="automations/:workflowId/executions" element={<Screen path="automations" allowedRoles={['super_admin', 'admin']}><ExecutionDetail /></Screen>} />
        <Route path="automations/:workflowId/executions/:execId" element={<Screen path="automations" allowedRoles={['super_admin', 'admin']}><ExecutionDetail /></Screen>} />
        {/* Content Pipeline: internal operator tooling only (super_admin | admin | content_manager). */}
        <Route path="pipeline" element={<Screen path="pipeline" allowedRoles={['super_admin', 'admin', 'content_manager']}><ContentPipeline /></Screen>} />
        {/*
          Unknown /admin/* paths fall through to the dashboard rather than the app's
          global 404, so a mistyped admin URL keeps the operator inside the admin shell.
        */}
        <Route path="*" element={<Screen path=""><AdminDashboard /></Screen>} />
      </Routes>
    </Suspense>
  );
}
