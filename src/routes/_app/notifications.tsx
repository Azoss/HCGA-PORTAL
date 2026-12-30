import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { getNotifications, markAllReadFn } from "@/functions/portal";
import { formatDateTime } from "@/lib/format";
import { NOTIFICATION_TEXT } from "@/lib/notifications";

export const Route = createFileRoute("/_app/notifications")({
  component: NotificationsPage,
  loader: () => getNotifications(),
});

function NotificationsPage() {
  const router = useRouter();
  const notifications = Route.useLoaderData();
  return (
    <div className="page page-narrow">
      <div className="page-head">
        <h1>Notifications</h1>
        {notifications.some((item) => !item.readAt) && (
          <Button
            onClick={async () => {
              await markAllReadFn();
              await router.invalidate();
            }}
            variant="secondary"
          >
            Mark all as read
          </Button>
        )}
      </div>
      {notifications.length > 0 ? (
        <ul className="list">
          {notifications.map((item) => (
            <li key={item.id}>
              <Link
                className="notification"
                data-unread={!item.readAt}
                params={{ number: item.number }}
                to="/requests/$number"
              >
                <span>
                  <strong>{item.number}</strong> {NOTIFICATION_TEXT[item.kind]}
                </span>
                <span className="meta">{formatDateTime(item.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          text="You'll see a message here when a request changes."
          title="No notifications"
        />
      )}
    </div>
  );
}
