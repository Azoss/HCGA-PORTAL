import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { RequestRow } from "@/components/request-parts";
import { EmptyState } from "@/components/ui/empty-state";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { getOwnRequests } from "@/functions/requests";

export const Route = createFileRoute("/_app/requests/")({
  component: RequestsPage,
  loader: () => getOwnRequests(),
});

const isFinished = (status: string) =>
  status === "closed" || status === "rejected";

function RequestsPage() {
  const requests = Route.useLoaderData();
  const [view, setView] = useState<"finished" | "open">("open");
  const open = requests.filter((request) => !isFinished(request.status));
  const finished = requests.filter((request) => isFinished(request.status));
  const shown = view === "open" ? open : finished;
  return (
    <div className="page page-narrow">
      <div className="page-head">
        <h1>My requests</h1>
        <Link className="button-link" to="/requests/new">
          New request
        </Link>
      </div>
      <SegmentedControl
        aria-label="Filter requests"
        onChange={setView}
        options={[
          { count: open.length, label: "Open", value: "open" },
          { count: finished.length, label: "Finished", value: "finished" },
        ]}
        value={view}
        variant="tray"
      />
      {shown.length > 0 ? (
        <ul className="list">
          {shown.map((request) => (
            <RequestRow key={request.id} request={request} />
          ))}
        </ul>
      ) : (
        <EmptyState
          text={
            view === "open"
              ? "Send a request to HC or GA and follow it here."
              : "Closed and rejected requests appear here."
          }
          title={view === "open" ? "No open requests" : "No finished requests"}
        />
      )}
    </div>
  );
}
