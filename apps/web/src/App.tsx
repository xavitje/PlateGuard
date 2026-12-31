import { createBrowserRouter, Navigate, Outlet } from 'react-router';
import { DashboardPage } from './admin/DashboardPage';
import { DrinksPage } from './admin/DrinksPage';
import { LayoutPage } from './admin/LayoutPage';
import { RevenuePage } from './admin/RevenuePage';
import { FloorPlanPage } from './admin/FloorPlanPage';
import { AllergiesPage } from './admin/AllergiesPage';
import { MenuPage } from './admin/MenuPage';
import { RecipesPage } from './admin/RecipesPage';
import { IncidentsPage } from './admin/IncidentsPage';
import { VisitsPage } from './admin/VisitsPage';
import { IntegrationsPage } from './admin/IntegrationsPage';
import { WebhooksPage } from './admin/WebhooksPage';
import { RestaurantPage } from './admin/RestaurantPage';
import { StaffPage } from './admin/StaffPage';
import { StartPage } from './admin/StartPage';
import { AdminLayout, AdminSection } from './routes/AdminPage';
import { AlertsPage } from './routes/AlertsPage';
import { ErrorPage } from './routes/ErrorPage';
import { GuestMenuPage } from './routes/GuestMenuPage';
import { KitchenPage } from './routes/KitchenPage';
import { LegalPage } from './legal/LegalPage';
import { LandingPage } from './routes/LandingPage';
import { LoginPage } from './routes/LoginPage';
import { PlatformPage } from './routes/PlatformPage';
import { ProfilePage } from './routes/ProfilePage';
import { SignupPage } from './routes/SignupPage';
import { TableDetailPage } from './routes/TableDetailPage';
import { BarPage } from './routes/BarPage';
import { TillClosePage } from './routes/TillClosePage';
import { TablesPage } from './routes/TablesPage';
import { HomeRedirect } from './shell/HomeRedirect';
import { useSession } from './service/ServiceProvider';
import { Tour } from './shell/Tour';
import { TabsLayout } from './shell/TabsLayout';

/**
 * Four surfaces:
 *  - the public site at "/" (signed out) with the free start at /signup,
 *  - the app: tables, alerts, profile and admin in one frame (green rail on a laptop, tab bar on a phone),
 *  - kitchen display, full screen without tabs (device mode),
 *  - public guest menu per location,
 *  - platform administration at /platform, for the people who run PlateGuard itself.
 */
export const router = createBrowserRouter([
  {
    // One error screen for every route: a crash anywhere, and every unknown address below.
    errorElement: <ErrorPage />,
    // The guided tour sits above every screen, so a step can move between them.
    element: (
      <>
        <Outlet />
        <Tour />
      </>
    ),
    children: [
      {
        element: <TabsLayout />,
        children: [
          { path: 'tables', element: <TablesPage /> },
          { path: 'tables/:label', element: <TableDetailPage /> },
          { path: 'bar', element: <BarPage /> },
          { path: 'bar/close', element: <TillClosePage /> },
          { path: 'alerts', element: <AlertsPage /> },
          { path: 'profile', element: <ProfilePage /> },
          {
            path: 'admin',
            element: <AdminLayout />,
            children: [
              { index: true, element: <Navigate to="recipes" replace /> },
              { path: 'start', element: <StartPage /> },
              { path: 'restaurant', element: <RestaurantPage /> },
              { path: 'recipes', element: <RecipesPage /> },
              { path: 'menus', element: <MenuPage /> },
              { path: 'drinks', element: <DrinksPage /> },
              { path: 'layout', element: <LayoutPage /> },
              { path: 'allergies', element: <AllergiesPage /> },
              { path: 'floor-plan', element: <FloorPlanPage /> },
              { path: 'staff', element: <StaffPage /> },
              { path: 'integrations', element: <IntegrationsPage /> },
              { path: 'webhooks', element: <WebhooksPage /> },
              { path: 'incidents', element: <IncidentsPage /> },
              { path: 'visits', element: <VisitsPage /> },
              { path: 'dashboard', element: <DashboardPage /> },
              { path: 'revenue', element: <RevenuePage /> },
              { path: ':section', element: <AdminSection /> },
            ],
          },
        ],
      },
      { index: true, element: <Home /> },
      { path: 'signup', element: <SignupPage /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'kitchen', element: <KitchenPage /> },
      { path: 'menu/:slug', element: <GuestMenuPage /> },
      { path: 'legal/:doc', element: <LegalPage /> },
      { path: 'platform', element: <PlatformPage /> },
      { path: '*', element: <ErrorPage /> },
    ],
  },
]);

/** "/": the site for a visitor, the app for someone signed in. */
function Home() {
  return useSession().signedIn ? <HomeRedirect /> : <LandingPage />;
}
