import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { Columns3, List, Search } from "lucide-react";
import type { DragEvent } from "react";
import { useState } from "react";
import { ActionDialog } from "@/components/action-dialog";
import { OverdueBadge, StatusBadge } from "@/components/request-parts";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
import { TextField } from "@/components/ui/text-field";
import { getBoard, getRequest } from "@/functions/requests";
import type { Action, Status, Unit, Viewer } from "@/lib/domain";
import {
  availableActions,
  isOverdue,
  isStaff,
  nextStatus,
  STATUS_LABELS,
} from "@/lib/domain";
import { formatDate } from "@/lib/format";
import type { RequestSummary } from "@/server/requests.server";

export const Route = createFileRoute("/_app/board")({
  beforeLoad: ({ context }) => {
    if (!isStaff(context.viewer)) {
      throw redirect({ to: "/" });
    }
  },
  component: BoardPage,
  loader: async () => ({ now: Date.now(), requests: await getBoard() }),
});

const COLUMNS: { statuses: Status[]; title: string }[] = [
  { statuses: ["new"], title: STATUS_LABELS.new },
  { statuses: ["in_progress"], title: STATUS_LABELS.in_progress },
  { statuses: ["waiting_info"], title: STATUS_LABELS.waiting_info },
  { statuses: ["resolved"], title: STATUS_LABELS.resolved },
  { statuses: ["closed", "rejected"], title: "Finished" },
];

/** The action that moves a card into a column, if this person may do it. Replies and confirmations are never drags. */
function dropAction(
  viewer: Viewer,
  request: RequestSummary,
  statuses: Status[]
): Action | undefined {
  return availableActions(viewer, request).find(
    (action) =>
      !(
        ["confirm", "reopen", "reply"].includes(action) ||
        statuses.includes(request.status)
      ) && statuses.includes(nextStatus(action, request, viewer.id))
  );
}

interface PendingAction {
  action: Action;
  pics: { department: string; id: number; name: string }[];
  request: RequestSummary;
}

function BoardCard({
  now,
  onDragEnd,
  onDragStart,
  request,
}: {
  now: number;
  onDragEnd: () => void;
  onDragStart: () => void;
  request: RequestSummary;
}) {
  return (
    <li>
      <Link
        className="board-card"
        data-overdue={isOverdue(request, now)}
        draggable
        onDragEnd={onDragEnd}
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", request.number);
          onDragStart();
        }}
        params={{ number: request.number }}
        to="/requests/$number"
      >
        <span className="board-card-top">
          <span className="meta">{request.number}</span>
          <OverdueBadge now={now} request={request} />
          {request.status === "rejected" && <StatusBadge status="rejected" />}
        </span>
        <span className="request-row-title">{request.category}</span>
        <span className="request-row-text">{request.description}</span>
        <span className="board-card-foot">
          {request.picName ? (
            <>
              <Avatar name={request.picName} size={20} /> {request.picName}
            </>
          ) : (
            <Badge tone="warning">Needs a PIC</Badge>
          )}
          <span className="meta">Due {formatDate(request.dueAt)}</span>
        </span>
      </Link>
    </li>
  );
}

function BoardPage() {
  const { now, requests } = Route.useLoaderData();
  const { viewer } = Route.useRouteContext();
  const [view, setView] = useState<"board" | "list">("board");
  const [unit, setUnit] = useState<"all" | Unit>("all");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [dragged, setDragged] = useState<RequestSummary | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);

  const needle = query.trim().toLowerCase();
  const shown = requests.filter(
    (request) =>
      (unit === "all" || request.unit === unit) &&
      (!overdueOnly || isOverdue(request, now)) &&
      [
        request.number,
        request.category,
        request.description,
        request.location,
        request.requesterName,
        request.picName ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle)
  );

  const drop = async (event: DragEvent, statuses: Status[]) => {
    event.preventDefault();
    const request = dragged;
    setDragged(null);
    const action = request && dropAction(viewer, request, statuses);
    if (request && action) {
      const { pics } =
        action === "assign"
          ? await getRequest({ data: { number: request.number } })
          : { pics: [] };
      setPending({ action, pics, request });
    }
  };

  return (
    <div className="page page-wide">
      <div className="page-head">
        <div>
          <h1>Team board</h1>
          <p className="meta">
            {viewer.role === "gl"
              ? `All ${viewer.units.join(" and ")} requests`
              : "Requests assigned to you"}
            . Finished requests stay for 14 days.
          </p>
        </div>
        <SegmentedControl
          aria-label="View"
          onChange={setView}
          options={[
            { icon: <Columns3 size={16} />, label: "Board", value: "board" },
            { icon: <List size={16} />, label: "List", value: "list" },
          ]}
          value={view}
          variant="tray"
        />
      </div>
      <div className="filters">
        <TextField
          aria-label="Search requests"
          clearable
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search number, person or place"
          prefix={<Search aria-hidden="true" size={16} />}
          type="search"
          value={query}
        />
        {viewer.units.length > 1 && (
          <SegmentedControl
            aria-label="Type of support"
            onChange={setUnit}
            options={[
              { label: "All", value: "all" },
              { label: "HC", value: "HC" },
              { label: "GA", value: "GA" },
            ]}
            value={unit}
            variant="tray"
          />
        )}
        <Switch
          checked={overdueOnly}
          label="Overdue only"
          onChange={(event) => setOverdueOnly(event.target.checked)}
        />
      </div>

      {view === "board" ? (
        <div className="board">
          {COLUMNS.map((column) => {
            const cards = shown.filter((request) =>
              column.statuses.includes(request.status)
            );
            const accepts =
              dragged && dropAction(viewer, dragged, column.statuses);
            return (
              // biome-ignore lint/a11y/noNoninteractiveElementInteractions: only a drop target; every move also has a button on the request page
              <section
                aria-label={column.title}
                className="board-column"
                data-accepts={Boolean(accepts)}
                key={column.title}
                onDragOver={(event) => {
                  if (accepts) {
                    event.preventDefault();
                  }
                }}
                onDrop={(event) => drop(event, column.statuses)}
              >
                <h2>
                  {column.title} <span className="meta">{cards.length}</span>
                </h2>
                <ul>
                  {cards.map((request) => (
                    <BoardCard
                      key={request.id}
                      now={now}
                      onDragEnd={() => setDragged(null)}
                      onDragStart={() => setDragged(request)}
                      request={request}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Request</th>
                <th>Requested by</th>
                <th>PIC</th>
                <th>Status</th>
                <th>Target</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((request) => (
                <tr key={request.id}>
                  <td>
                    <Link
                      className="text-link"
                      params={{ number: request.number }}
                      to="/requests/$number"
                    >
                      {request.number}
                    </Link>
                    <br />
                    {request.category}
                  </td>
                  <td>
                    {request.requesterName}
                    <br />
                    <span className="meta">{request.location}</span>
                  </td>
                  <td>{request.picName ?? "Not assigned"}</td>
                  <td>
                    <StatusBadge status={request.status} />
                  </td>
                  <td>
                    {formatDate(request.dueAt)}{" "}
                    <OverdueBadge now={now} request={request} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 && (
            <EmptyState
              text="Change the filters to see more."
              title="No requests match"
            />
          )}
        </div>
      )}

      {pending !== null && (
        <ActionDialog
          action={pending.action}
          number={pending.request.number}
          onClose={() => setPending(null)}
          picId={pending.request.picId}
          pics={pending.pics}
        />
      )}
    </div>
  );
}
