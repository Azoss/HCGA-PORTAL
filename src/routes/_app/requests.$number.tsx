import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ACTION_COPY, ActionDialog } from "@/components/action-dialog";
import { OverdueBadge, StatusBadge } from "@/components/request-parts";
import { Button } from "@/components/ui/button";
import { Rating } from "@/components/ui/rating";
import { getRequest } from "@/functions/requests";
import type { Action, Status } from "@/lib/domain";
import { AUTO_CLOSE_DAYS, DAY, STATUS_LABELS } from "@/lib/domain";
import { formatDate, formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_app/requests/$number")({
  component: RequestPage,
  loader: async ({ params }) => ({
    ...(await getRequest({ data: { number: params.number } })),
    now: Date.now(),
  }),
});

const EVENT_TEXT: Record<string, string> = {
  ask_info: "asked for more information",
  assign: "assigned a PIC",
  auto_close: `Closed automatically after ${AUTO_CLOSE_DAYS} days without a reply`,
  confirm: "confirmed the work is done",
  reject: "rejected the request",
  reopen: "said it isn't fixed yet",
  reply: "replied",
  resolve: "marked it resolved",
  resume: "resumed work",
  start: "started work",
  submit: "sent the request",
};

const PRIMARY: Action[] = ["start", "resolve", "resume", "confirm"];

function RequestPage() {
  const { actions, events, now, photos, pics, request } = Route.useLoaderData();
  const { viewer } = Route.useRouteContext();
  const [action, setAction] = useState<Action | null>(null);
  const isRequester = viewer.id === request.requesterId;
  const label = (item: Action) =>
    item === "assign" && request.picId
      ? "Change PIC"
      : ACTION_COPY[item].button;

  return (
    <div className="page">
      <div className="request-head">
        <p className="meta">{request.number}</p>
        <h1>{request.category}</h1>
        <div className="badges">
          <StatusBadge status={request.status} />
          <OverdueBadge now={now} request={request} />
        </div>
      </div>
      <div className="request-columns">
        <div className="stack">
          {isRequester && request.status === "resolved" && (
            <p className="callout">
              The team marked this as resolved. Please confirm the result by{" "}
              {formatDate((request.resolvedAt ?? now) + AUTO_CLOSE_DAYS * DAY)},
              or it closes automatically.
            </p>
          )}
          {isRequester && request.status === "waiting_info" && (
            <p className="callout">
              The team needs more information. Reply so they can continue.
            </p>
          )}
          <section className="panel">
            <h2>Details</h2>
            <p className="prose">{request.description}</p>
            {photos.length > 0 && (
              <div className="photos">
                {photos.map((id, index) => (
                  <a
                    className="photo"
                    href={`/photos/${id}`}
                    key={id}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <img
                      alt={`Attachment ${index + 1}`}
                      height={96}
                      src={`/photos/${id}`}
                      width={96}
                    />
                  </a>
                ))}
              </div>
            )}
          </section>
          {actions.length > 0 && (
            <div className="actions">
              {actions.map((item) => (
                <Button
                  key={item}
                  onClick={() => setAction(item)}
                  size="lg"
                  variant={
                    PRIMARY.includes(item) ||
                    (item === "assign" && !request.picId) ||
                    (item === "reply" &&
                      isRequester &&
                      request.status === "waiting_info")
                      ? "primary"
                      : "secondary"
                  }
                >
                  {label(item)}
                </Button>
              ))}
            </div>
          )}
          <section className="panel">
            <h2>History</h2>
            <ol className="timeline">
              {events.map((event) => (
                <li key={event.id}>
                  <p>
                    {event.actorName ? (
                      <strong>{event.actorName} </strong>
                    ) : null}
                    {event.picName
                      ? `assigned ${event.picName}`
                      : (EVENT_TEXT[event.action] ?? event.action)}
                  </p>
                  {event.note ? (
                    <p className="prose note">{event.note}</p>
                  ) : null}
                  <p className="meta">
                    {formatDateTime(event.createdAt)}
                    {event.fromStatus !== event.toStatus &&
                      ` · ${STATUS_LABELS[event.toStatus as Status]}`}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        </div>
        <aside className="panel">
          <dl className="facts">
            <dt>Requested by</dt>
            <dd>
              {request.requesterName}
              <br />
              <span className="meta">
                {request.requesterDepartment}
                {request.requesterPhone ? ` · ${request.requesterPhone}` : null}
              </span>
            </dd>
            {request.location !== "" && (
              <>
                <dt>Location</dt>
                <dd>{request.location}</dd>
              </>
            )}
            <dt>PIC</dt>
            <dd>{request.picName ?? "Not assigned yet"}</dd>
            <dt>Sent</dt>
            <dd>{formatDateTime(request.createdAt)}</dd>
            <dt>Target</dt>
            <dd>{formatDateTime(request.dueAt)}</dd>
            {request.rating !== null && (
              <>
                <dt>Satisfaction</dt>
                <dd>
                  <Rating readOnly value={request.rating} />
                </dd>
              </>
            )}
          </dl>
        </aside>
      </div>
      {action !== null && (
        <ActionDialog
          action={action}
          number={request.number}
          onClose={() => setAction(null)}
          picId={request.picId}
          pics={pics}
        />
      )}
    </div>
  );
}
