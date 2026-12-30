import { createFileRoute, redirect } from "@tanstack/react-router";
import { Pencil, Plus, Search } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import {
  AccountDialog,
  AnnouncementDialog,
  CategoryDialog,
  ServiceDialog,
} from "@/components/settings-dialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { TextField } from "@/components/ui/text-field";
import { getSettingsFn } from "@/functions/portal";
import { ROLE_LABELS } from "@/lib/domain";
import { formatDate, formatDateTime } from "@/lib/format";

type Section = "accounts" | "announcements" | "categories" | "services";

export const Route = createFileRoute("/_app/settings")({
  beforeLoad: ({ context }) => {
    if (context.viewer.role !== "admin") {
      throw redirect({ to: "/" });
    }
  },
  component: SettingsPage,
  loader: async () => ({ now: Date.now(), settings: await getSettingsFn() }),
});

const NEW_LABELS: Record<Section, string | null> = {
  accounts: "New account",
  announcements: "New announcement",
  categories: "New category",
  services: null,
};

function SettingRow({
  badges,
  detail,
  name,
  onEdit,
}: {
  badges?: ReactNode;
  detail: string;
  name: string;
  onEdit: () => void;
}) {
  return (
    <li className="setting-row">
      <span className="request-row-main">
        <span className="request-row-title">
          {name} {badges}
        </span>
        <span className="meta">{detail}</span>
      </span>
      <Button
        aria-label={`Edit ${name}`}
        icon={<Pencil size={15} />}
        onClick={onEdit}
        variant="secondary"
      >
        Edit
      </Button>
    </li>
  );
}

function SettingsPage() {
  const { now, settings } = Route.useLoaderData();
  const { accounts, announcements, categories, services } = settings;
  const [section, setSection] = useState<Section>("services");
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [query, setQuery] = useState("");
  const close = () => setEditing(null);
  const find = <Item extends { id: number }>(items: Item[]) =>
    items.find((item) => item.id === editing) ?? null;
  const service = find(services);
  const newLabel = NEW_LABELS[section];
  const shownAccounts = accounts.filter((account) =>
    `${account.name} ${account.nrp} ${account.department}`
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  );

  return (
    <div className="page page-narrow">
      <div className="page-head">
        <h1>Settings</h1>
        {newLabel !== null && (
          <Button icon={<Plus size={16} />} onClick={() => setEditing("new")}>
            {newLabel}
          </Button>
        )}
      </div>
      <div className="scroll-x">
        <SegmentedControl
          aria-label="Settings section"
          onChange={(value) => {
            setSection(value);
            close();
          }}
          options={[
            { label: "Services", value: "services" },
            { label: "Categories", value: "categories" },
            { label: "Announcements", value: "announcements" },
            { label: "Accounts", value: "accounts" },
          ]}
          value={section}
          variant="tray"
        />
      </div>
      {section === "accounts" && (
        <TextField
          aria-label="Search accounts"
          clearable
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, NRP or department"
          prefix={<Search aria-hidden="true" size={16} />}
          size="lg"
          type="search"
          value={query}
        />
      )}
      <ul className="list">
        {section === "services" &&
          services.map((item) => (
            <SettingRow
              badges={
                <>
                  {item.disruption !== "" && (
                    <Badge tone="warning">Disruption</Badge>
                  )}
                  {!item.visible && <Badge>Hidden</Badge>}
                  {!(item.unit || item.url) && (
                    <Badge tone="warning">Link not set</Badge>
                  )}
                </>
              }
              detail={
                item.unit
                  ? "Requests in this portal"
                  : item.url || "Opens an existing system"
              }
              key={item.id}
              name={item.name}
              onEdit={() => setEditing(item.id)}
            />
          ))}
        {section === "categories" &&
          categories.map((item) => {
            const pic = accounts.find((one) => one.id === item.defaultPicId);
            const route =
              item.directToPic && pic
                ? `Direct to ${pic.name}`
                : "Assigned by GL";
            return (
              <SettingRow
                badges={
                  <>
                    <Badge tone="info">{item.unit}</Badge>
                    {!item.active && <Badge>Hidden</Badge>}
                    {item.directToPic && !pic && (
                      <Badge tone="warning">Needs a default PIC</Badge>
                    )}
                  </>
                }
                detail={`${item.targetDays} ${item.targetDays === 1 ? "day" : "days"} · ${route}`}
                key={item.id}
                name={item.name}
                onEdit={() => setEditing(item.id)}
              />
            );
          })}
        {section === "announcements" &&
          announcements.map((item) => (
            <SettingRow
              badges={
                item.startsAt <= now && item.endsAt >= now ? (
                  <Badge tone="success">Showing</Badge>
                ) : (
                  <Badge>{item.endsAt < now ? "Ended" : "Scheduled"}</Badge>
                )
              }
              detail={`${formatDate(item.startsAt)} to ${formatDate(item.endsAt)}`}
              key={item.id}
              name={item.title}
              onEdit={() => setEditing(item.id)}
            />
          ))}
        {section === "accounts" &&
          shownAccounts.map((item) => (
            <SettingRow
              badges={
                <>
                  <Badge tone={item.role === "employee" ? "neutral" : "info"}>
                    {ROLE_LABELS[item.role]}
                    {item.units.length > 0 && ` · ${item.units.join(", ")}`}
                  </Badge>
                  {!item.active && <Badge tone="danger">Inactive</Badge>}
                </>
              }
              detail={`${item.nrp} · ${item.department} · ${
                item.lastLoginAt
                  ? `Last sign-in ${formatDateTime(item.lastLoginAt)}`
                  : "Never signed in"
              }`}
              key={item.id}
              name={item.name}
              onEdit={() => setEditing(item.id)}
            />
          ))}
      </ul>
      {section === "announcements" && announcements.length === 0 && (
        <p className="meta">No announcements yet.</p>
      )}

      {editing && section === "services" && service && (
        <ServiceDialog onClose={close} service={service} />
      )}
      {editing && section === "categories" && (
        <CategoryDialog
          accounts={accounts}
          category={find(categories)}
          onClose={close}
        />
      )}
      {editing && section === "announcements" && (
        <AnnouncementDialog
          announcement={find(announcements)}
          onClose={close}
        />
      )}
      {editing && section === "accounts" && (
        <AccountDialog account={find(accounts)} onClose={close} />
      )}
    </div>
  );
}
