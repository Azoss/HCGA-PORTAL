import { useRouter } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useState } from "react";
import {
  deleteAnnouncementFn,
  resetPinFn,
  saveAccountFn,
  saveAnnouncementFn,
  saveCategoryFn,
  saveServiceFn,
} from "@/functions/portal";
import type { Role, Unit } from "@/lib/domain";
import { DAY, ROLE_LABELS, ROLES } from "@/lib/domain";
import { endOfDay, startOfDay, toDateInput } from "@/lib/format";
import type { Settings } from "@/server/portal.server";
import { FormError, useSubmit } from "./feedback";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { SegmentedControl } from "./ui/segmented-control";
import { Select } from "./ui/select";
import { Switch } from "./ui/switch";
import { TextArea } from "./ui/text-area";
import { TextField } from "./ui/text-field";

type Service = Settings["services"][number];
type Category = Settings["categories"][number];
type Announcement = Settings["announcements"][number];
export type Account = Settings["accounts"][number];

const UNIT_OPTIONS: { label: string; value: Unit }[] = [
  { label: "HC", value: "HC" },
  { label: "GA", value: "GA" },
];

const picsFor = (accounts: Account[], unit: Unit) =>
  accounts.filter(
    (account) =>
      account.active &&
      (account.role === "pic" || account.role === "gl") &&
      account.units.includes(unit)
  );

function EditDialog({
  children,
  extra,
  onClose,
  save,
  title,
}: {
  children: ReactNode;
  extra?: ReactNode;
  onClose: () => void;
  /** Return false to keep the dialog open after saving. */
  save: () => Promise<unknown>;
  title: string;
}) {
  const router = useRouter();
  const { busy, error, submit } = useSubmit();
  return (
    <Dialog
      footer={
        <>
          {extra}
          <Button onClick={onClose} variant="secondary">
            Cancel
          </Button>
          <Button
            loading={busy}
            onClick={() =>
              submit(async () => {
                const result = await save();
                await router.invalidate();
                if (result !== false) {
                  onClose();
                }
              })
            }
          >
            Save
          </Button>
        </>
      }
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open
      title={title}
    >
      <div className="stack">
        {children}
        <FormError message={error} />
      </div>
    </Dialog>
  );
}

export function ServiceDialog({
  onClose,
  service,
}: {
  onClose: () => void;
  service: Service;
}) {
  const [form, setForm] = useState(service);
  const text = (
    key: "contactName" | "contactPhone" | "description" | "name" | "url",
    label: string,
    maxLength: number
  ) => (
    <TextField
      label={label}
      maxLength={maxLength}
      onChange={(event) => setForm({ ...form, [key]: event.target.value })}
      size="lg"
      value={form[key]}
    />
  );
  return (
    <EditDialog
      onClose={onClose}
      save={() => {
        const { slug: _slug, unit: _unit, ...data } = form;
        return saveServiceFn({ data: { ...data, url: form.url.trim() } });
      }}
      title={`Edit ${service.name}`}
    >
      {text("name", "Menu name", 40)}
      {text("description", "Description", 120)}
      {!service.unit && text("url", "Link to the existing system", 500)}
      {text("contactName", "Contact person", 80)}
      {text("contactPhone", "Contact phone", 30)}
      <TextField
        hint="Shown on the menu while the service has a problem. Leave empty when it works."
        label="Disruption message"
        maxLength={200}
        onChange={(event) =>
          setForm({ ...form, disruption: event.target.value })
        }
        size="lg"
        value={form.disruption}
      />
      <TextField
        label="Position in the menu"
        max={99}
        min={1}
        onChange={(event) =>
          setForm({ ...form, position: Number(event.target.value) })
        }
        size="lg"
        type="number"
        value={form.position}
      />
      <Switch
        checked={form.visible}
        label="Show in the menu"
        onChange={(event) =>
          setForm({ ...form, visible: event.target.checked })
        }
      />
    </EditDialog>
  );
}

export function CategoryDialog({
  accounts,
  category,
  onClose,
}: {
  accounts: Account[];
  category: Category | null;
  onClose: () => void;
}) {
  const [form, setForm] = useState(
    category ?? {
      active: true,
      defaultPicId: null as number | null,
      directToPic: false,
      id: null,
      name: "",
      targetDays: 3,
      unit: "GA" as Unit,
    }
  );
  return (
    <EditDialog
      onClose={onClose}
      save={() => saveCategoryFn({ data: form })}
      title={category ? `Edit ${category.name}` : "New category"}
    >
      {!category && (
        <SegmentedControl
          aria-label="Type of support"
          onChange={(unit) => setForm({ ...form, defaultPicId: null, unit })}
          options={UNIT_OPTIONS}
          value={form.unit}
          variant="tray"
        />
      )}
      <TextField
        label="Name"
        maxLength={60}
        onChange={(event) => setForm({ ...form, name: event.target.value })}
        size="lg"
        value={form.name}
      />
      <TextField
        label="Target"
        max={90}
        min={1}
        onChange={(event) =>
          setForm({ ...form, targetDays: Number(event.target.value) })
        }
        size="lg"
        suffix="days"
        type="number"
        value={form.targetDays}
      />
      <Select
        key={form.unit}
        label="Default PIC"
        onChange={(value) =>
          setForm({ ...form, defaultPicId: Number(value) || null })
        }
        options={[
          { label: "None", value: "none" },
          ...picsFor(accounts, form.unit).map((account) => ({
            description: account.department,
            label: account.name,
            value: String(account.id),
          })),
        ]}
        size="lg"
        value={form.defaultPicId ? String(form.defaultPicId) : "none"}
      />
      <Switch
        checked={form.directToPic}
        description="The request skips the GL and goes to the default PIC."
        label="Send directly to the PIC"
        onChange={(event) =>
          setForm({ ...form, directToPic: event.target.checked })
        }
      />
      <Switch
        checked={form.active}
        label="Employees can choose this category"
        onChange={(event) => setForm({ ...form, active: event.target.checked })}
      />
    </EditDialog>
  );
}

export function AnnouncementDialog({
  announcement,
  onClose,
}: {
  announcement: Announcement | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [form, setForm] = useState(() => ({
    body: announcement?.body ?? "",
    ends: toDateInput(announcement?.endsAt ?? Date.now() + 7 * DAY),
    starts: toDateInput(announcement?.startsAt ?? Date.now()),
    title: announcement?.title ?? "",
  }));
  const { busy, submit } = useSubmit();
  return (
    <EditDialog
      extra={
        announcement && (
          <Button
            loading={busy}
            onClick={() =>
              submit(async () => {
                await deleteAnnouncementFn({ data: { id: announcement.id } });
                await router.invalidate();
                onClose();
              })
            }
            variant="destructive"
          >
            Delete
          </Button>
        )
      }
      onClose={onClose}
      save={() =>
        saveAnnouncementFn({
          data: {
            body: form.body,
            endsAt: endOfDay(form.ends),
            id: announcement?.id ?? null,
            startsAt: startOfDay(form.starts),
            title: form.title,
          },
        })
      }
      title={announcement ? "Edit announcement" : "New announcement"}
    >
      <TextField
        label="Title"
        maxLength={100}
        onChange={(event) => setForm({ ...form, title: event.target.value })}
        size="lg"
        value={form.title}
      />
      <TextArea
        label="Message"
        maxLength={1000}
        minRows={4}
        onChange={(event) => setForm({ ...form, body: event.target.value })}
        value={form.body}
      />
      <div className="field-pair">
        <TextField
          label="First day"
          onChange={(event) => setForm({ ...form, starts: event.target.value })}
          size="lg"
          type="date"
          value={form.starts}
        />
        <TextField
          label="Last day"
          onChange={(event) => setForm({ ...form, ends: event.target.value })}
          size="lg"
          type="date"
          value={form.ends}
        />
      </div>
    </EditDialog>
  );
}

function TemporaryPin({
  name,
  onClose,
  pin,
}: {
  name: string;
  onClose: () => void;
  pin: string;
}) {
  return (
    <Dialog
      description={`Give this PIN to ${name} in person. It is shown only once, and they must replace it when they sign in.`}
      footer={<Button onClick={onClose}>Done</Button>}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open
      title="Temporary PIN"
    >
      <p className="temporary-pin">{pin}</p>
    </Dialog>
  );
}

export function AccountDialog({
  account,
  onClose,
}: {
  account: Account | null;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    active: account?.active ?? true,
    department: account?.department ?? "",
    id: account?.id ?? null,
    name: account?.name ?? "",
    nrp: account?.nrp ?? "",
    phone: account?.phone ?? "",
    role: account?.role ?? ("employee" as Role),
    units: account?.units ?? [],
  });
  const [pin, setPin] = useState<string | null>(null);
  const { busy, submit } = useSubmit();
  const staff = form.role === "pic" || form.role === "gl";

  if (pin) {
    return <TemporaryPin name={form.name} onClose={onClose} pin={pin} />;
  }
  const text = (
    key: "department" | "name" | "nrp" | "phone",
    label: string,
    maxLength: number
  ) => (
    <TextField
      label={label}
      maxLength={maxLength}
      onChange={(event) => setForm({ ...form, [key]: event.target.value })}
      size="lg"
      value={form[key]}
    />
  );
  return (
    <EditDialog
      extra={
        account && (
          <Button
            loading={busy}
            onClick={() =>
              submit(async () => {
                setPin(await resetPinFn({ data: { id: account.id } }));
              })
            }
            variant="secondary"
          >
            Reset PIN
          </Button>
        )
      }
      onClose={onClose}
      save={async () => {
        const temporary = await saveAccountFn({ data: form });
        if (temporary) {
          setPin(temporary);
          return false;
        }
      }}
      title={account ? `Edit ${account.name}` : "New account"}
    >
      {text("nrp", "NRP", 30)}
      {text("name", "Full name", 80)}
      {text("department", "Department", 60)}
      {text("phone", "Phone", 30)}
      <Select
        label="Role"
        onChange={(value) => setForm({ ...form, role: value as Role })}
        options={ROLES.map((role) => ({
          label: ROLE_LABELS[role],
          value: role,
        }))}
        size="lg"
        value={form.role}
      />
      {staff === true &&
        UNIT_OPTIONS.map(({ label, value }) => (
          <Switch
            checked={form.units.includes(value)}
            key={value}
            label={`Handles ${label} requests`}
            onChange={(event) =>
              setForm({
                ...form,
                units: event.target.checked
                  ? [...form.units, value]
                  : form.units.filter((unit) => unit !== value),
              })
            }
          />
        ))}
      <Switch
        checked={form.active}
        description="Turn off when someone leaves. They are signed out right away."
        label="Active"
        onChange={(event) => setForm({ ...form, active: event.target.checked })}
      />
    </EditDialog>
  );
}
