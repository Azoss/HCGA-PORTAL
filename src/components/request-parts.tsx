import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type { Status } from "@/lib/domain";
import { isOverdue, STATUS_LABELS } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import type { RequestSummary } from "@/server/requests.server";
import type { BadgeTone } from "./ui/badge";
import { Badge } from "./ui/badge";

const TONES: Record<Status, BadgeTone> = {
  closed: "neutral",
  in_progress: "info",
  new: "purple",
  rejected: "danger",
  resolved: "success",
  waiting_info: "warning",
};

export function StatusBadge({ status }: { status: Status }) {
  return (
    <Badge dot tone={TONES[status]}>
      {STATUS_LABELS[status]}
    </Badge>
  );
}

export function OverdueBadge({
  now,
  request,
}: {
  now: number;
  request: RequestSummary;
}) {
  return isOverdue(request, now) ? <Badge tone="danger">Overdue</Badge> : null;
}

export function RequestRow({ request }: { request: RequestSummary }) {
  return (
    <li>
      <Link
        className="request-row"
        params={{ number: request.number }}
        to="/requests/$number"
      >
        <span className="request-row-main">
          <span className="request-row-title">{request.category}</span>
          <span className="request-row-text">{request.description}</span>
          <span className="meta">
            {request.number} · {formatDate(request.createdAt)}
          </span>
        </span>
        <StatusBadge status={request.status} />
        <ChevronRight aria-hidden="true" size={16} />
      </Link>
    </li>
  );
}
