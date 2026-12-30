import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useRouter,
} from "@tanstack/react-router";
import {
  Bell,
  CircleHelp,
  ClipboardList,
  House,
  Kanban,
  KeyRound,
  LogOut,
  Settings,
} from "lucide-react";
import { useEffect } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { getViewer, signOutFn } from "@/functions/auth";
import { getUnread } from "@/functions/portal";
import type { Viewer } from "@/lib/domain";
import { isStaff, ROLE_LABELS } from "@/lib/domain";

const REFRESH_MS = 60_000;

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const viewer = await getViewer();
    if (!viewer) {
      throw redirect({
        search: location.pathname === "/" ? {} : { next: location.href },
        to: "/login",
      });
    }
    if (viewer.mustChangePin) {
      throw redirect({ to: "/change-pin" });
    }
    return { viewer };
  },
  component: AppShell,
  loader: () => getUnread(),
});

function navigation(viewer: Viewer) {
  return [
    { exact: true, icon: House, label: "Home", to: "/" as const },
    {
      exact: false,
      icon: ClipboardList,
      label: "Requests",
      to: "/requests" as const,
    },
    ...(isStaff(viewer)
      ? [
          {
            exact: false,
            icon: Kanban,
            label: "Team board",
            to: "/board" as const,
          },
        ]
      : []),
    ...(viewer.role === "admin"
      ? [
          {
            exact: false,
            icon: Settings,
            label: "Settings",
            to: "/settings" as const,
          },
        ]
      : []),
    { exact: false, icon: CircleHelp, label: "Help", to: "/help" as const },
  ];
}

function AppShell() {
  const router = useRouter();
  const { viewer } = Route.useRouteContext();
  const unread = Route.useLoaderData();

  // Keeps the bell, requests and board current while the page is open and visible.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        router.invalidate();
      }
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [router]);

  return (
    <div className="shell">
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <header className="topbar">
        <Link className="brand" to="/">
          <img alt="" height={28} src="/favicon.svg" width={28} />
          HCGA Portal
        </Link>
        <Link
          aria-label={
            unread ? `Notifications, ${unread} unread` : "Notifications"
          }
          className="icon-link"
          to="/notifications"
        >
          <Bell aria-hidden="true" size={20} />
          {unread > 0 && <Badge count={unread} tone="danger" />}
        </Link>
        <details className="account">
          <summary aria-label="Your account">
            <Avatar name={viewer.name} size={32} />
          </summary>
          <div className="account-menu">
            <p className="account-name">{viewer.name}</p>
            <p className="meta">
              {viewer.nrp} · {ROLE_LABELS[viewer.role]}
            </p>
            <Link to="/change-pin">
              <KeyRound aria-hidden="true" size={16} /> Change PIN
            </Link>
            <button
              onClick={async () => {
                await signOutFn();
                await router.invalidate();
              }}
              type="button"
            >
              <LogOut aria-hidden="true" size={16} /> Sign out
            </button>
          </div>
        </details>
      </header>
      <nav aria-label="Main" className="nav">
        {navigation(viewer).map(({ exact, icon: Icon, label, to }) => (
          <Link activeOptions={{ exact }} key={to} to={to}>
            <Icon aria-hidden="true" size={20} />
            {label}
          </Link>
        ))}
      </nav>
      <main id="content">
        <Outlet />
      </main>
    </div>
  );
}
