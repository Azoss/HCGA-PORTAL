import { env } from "cloudflare:workers";
import type { Role, Unit, Viewer } from "@/lib/domain";
import type { NotificationKind } from "@/lib/notifications";
import { unitsOf } from "./auth.server";
import { UserError } from "./errors";
import { hashPin, randomPin } from "./pin";

export interface Service {
  contactName: string;
  contactPhone: string;
  description: string;
  disruption: string;
  id: number;
  name: string;
  position: number;
  slug: string;
  unit: Unit | null;
  url: string;
  visible: boolean;
}

export async function listServices(includeHidden = false): Promise<Service[]> {
  const { results } = await env.DB.prepare(
    `SELECT id, slug, name, description, unit, url, contact_name AS contactName, contact_phone AS contactPhone,
       disruption, visible, position
     FROM services WHERE visible = 1 OR ? ORDER BY position, id`
  )
    .bind(includeHidden ? 1 : 0)
    .all<Omit<Service, "visible"> & { visible: number }>();
  return results.map((row) => ({ ...row, visible: row.visible === 1 }));
}

export async function listActiveCategories() {
  const { results } = await env.DB.prepare(
    "SELECT id, unit, name, target_days AS targetDays FROM categories WHERE active = 1 ORDER BY unit DESC, id"
  ).all<{ id: number; name: string; targetDays: number; unit: Unit }>();
  return results;
}

interface Announcement {
  body: string;
  endsAt: number;
  id: number;
  startsAt: number;
  title: string;
}

export async function listAnnouncements(currentOnly: boolean) {
  const now = Date.now();
  const { results } = await env.DB.prepare(
    `SELECT id, title, body, starts_at AS startsAt, ends_at AS endsAt FROM announcements
     ${currentOnly ? "WHERE starts_at <= ?1 AND ends_at >= ?1" : "WHERE ?1 > 0"} ORDER BY starts_at DESC LIMIT 50`
  )
    .bind(now)
    .all<Announcement>();
  return results;
}

export async function countUnread(viewer: Viewer) {
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM notifications WHERE account_id = ? AND read_at IS NULL"
  )
    .bind(viewer.id)
    .first<{ total: number }>();
  return row?.total ?? 0;
}

export async function listNotifications(viewer: Viewer) {
  const { results } = await env.DB.prepare(
    `SELECT n.id, n.kind, n.read_at AS readAt, n.created_at AS createdAt, r.number
     FROM notifications n JOIN requests r ON r.id = n.request_id
     WHERE n.account_id = ? ORDER BY n.id DESC LIMIT 100`
  )
    .bind(viewer.id)
    .all<{
      createdAt: number;
      id: number;
      kind: NotificationKind;
      number: string;
      readAt: number | null;
    }>();
  return results;
}

export const markAllRead = (viewer: Viewer) =>
  env.DB.prepare(
    "UPDATE notifications SET read_at = ? WHERE account_id = ? AND read_at IS NULL"
  )
    .bind(Date.now(), viewer.id)
    .run();

export async function getSettings() {
  const [services, announcements, categories, accounts] = await Promise.all([
    listServices(true),
    listAnnouncements(false),
    env.DB.prepare(
      `SELECT id, unit, name, target_days AS targetDays, default_pic_id AS defaultPicId,
         direct_to_pic AS directToPic, active FROM categories ORDER BY unit DESC, id`
    ).all<{
      active: number;
      defaultPicId: number | null;
      directToPic: number;
      id: number;
      name: string;
      targetDays: number;
      unit: Unit;
    }>(),
    env.DB.prepare(
      `SELECT id, nrp, name, department, phone, role, covers_hc, covers_ga, active, last_login_at AS lastLoginAt
       FROM accounts ORDER BY name`
    ).all<{
      active: number;
      covers_ga: number;
      covers_hc: number;
      department: string;
      id: number;
      lastLoginAt: number | null;
      name: string;
      nrp: string;
      phone: string;
      role: Role;
    }>(),
  ]);
  return {
    accounts: accounts.results.map((row) => ({
      active: row.active === 1,
      department: row.department,
      id: row.id,
      lastLoginAt: row.lastLoginAt,
      name: row.name,
      nrp: row.nrp,
      phone: row.phone,
      role: row.role,
      units: unitsOf(row),
    })),
    announcements,
    categories: categories.results.map((row) => ({
      ...row,
      active: row.active === 1,
      directToPic: row.directToPic === 1,
    })),
    services,
  };
}

export type Settings = Awaited<ReturnType<typeof getSettings>>;

export const saveService = (input: Omit<Service, "slug" | "unit">) =>
  env.DB.prepare(
    `UPDATE services SET name = ?, description = ?, url = ?, contact_name = ?, contact_phone = ?, disruption = ?, visible = ?, position = ?
     WHERE id = ?`
  )
    .bind(
      input.name,
      input.description,
      input.url,
      input.contactName,
      input.contactPhone,
      input.disruption,
      input.visible ? 1 : 0,
      input.position,
      input.id
    )
    .run();

export interface CategoryInput {
  active: boolean;
  defaultPicId: number | null;
  directToPic: boolean;
  id: number | null;
  name: string;
  targetDays: number;
  unit: Unit;
}

export async function saveCategory(input: CategoryInput) {
  const existing = input.id
    ? await env.DB.prepare("SELECT unit FROM categories WHERE id = ?")
        .bind(input.id)
        .first<{ unit: Unit }>()
    : null;
  // A category keeps its unit, because past requests rely on it.
  const unit = existing?.unit ?? input.unit;
  if (input.directToPic && !input.defaultPicId) {
    throw new UserError("Choose a default PIC to send requests directly.");
  }
  if (input.defaultPicId) {
    const pic = await env.DB.prepare(
      `SELECT id FROM accounts WHERE id = ? AND active = 1 AND role IN ('pic', 'gl')
       AND ${unit === "HC" ? "covers_hc" : "covers_ga"} = 1`
    )
      .bind(input.defaultPicId)
      .first();
    if (!pic) {
      throw new UserError(`Choose a default PIC who handles ${unit} requests.`);
    }
  }
  const duplicate = await env.DB.prepare(
    "SELECT id FROM categories WHERE unit = ? AND name = ? AND id IS NOT ?"
  )
    .bind(unit, input.name, input.id)
    .first();
  if (duplicate) {
    throw new UserError("A category with this name already exists.");
  }
  const values = [
    input.name,
    input.targetDays,
    input.defaultPicId,
    input.directToPic ? 1 : 0,
    input.active ? 1 : 0,
  ];
  await (input.id
    ? env.DB.prepare(
        "UPDATE categories SET name = ?, target_days = ?, default_pic_id = ?, direct_to_pic = ?, active = ? WHERE id = ?"
      ).bind(...values, input.id)
    : env.DB.prepare(
        "INSERT INTO categories (name, target_days, default_pic_id, direct_to_pic, active, unit) VALUES (?, ?, ?, ?, ?, ?)"
      ).bind(...values, unit)
  ).run();
}

export const saveAnnouncement = (
  input: Omit<Announcement, "id"> & { id: number | null }
) =>
  (input.id
    ? env.DB.prepare(
        "UPDATE announcements SET title = ?, body = ?, starts_at = ?, ends_at = ? WHERE id = ?"
      ).bind(input.title, input.body, input.startsAt, input.endsAt, input.id)
    : env.DB.prepare(
        "INSERT INTO announcements (title, body, starts_at, ends_at) VALUES (?, ?, ?, ?)"
      ).bind(input.title, input.body, input.startsAt, input.endsAt)
  ).run();

export const deleteAnnouncement = (id: number) =>
  env.DB.prepare("DELETE FROM announcements WHERE id = ?").bind(id).run();

export interface AccountInput {
  active: boolean;
  department: string;
  id: number | null;
  name: string;
  nrp: string;
  phone: string;
  role: Role;
  units: Unit[];
}

/** Returns the temporary PIN of a new account. It is shown once and never stored in readable form. */
export async function saveAccount(viewer: Viewer, input: AccountInput) {
  const staff = input.role === "pic" || input.role === "gl";
  if (staff && input.units.length === 0) {
    throw new UserError("Choose HC, GA or both for this role.");
  }
  if (input.id === viewer.id && (input.role !== "admin" || !input.active)) {
    throw new UserError(
      "You can't change your own role or deactivate yourself. Ask another administrator."
    );
  }
  const duplicate = await env.DB.prepare(
    "SELECT id FROM accounts WHERE nrp = ? AND id IS NOT ?"
  )
    .bind(input.nrp, input.id)
    .first();
  if (duplicate) {
    throw new UserError("Another account already uses this NRP.");
  }
  const values = [
    input.nrp,
    input.name,
    input.department,
    input.phone,
    input.role,
    staff && input.units.includes("HC") ? 1 : 0,
    staff && input.units.includes("GA") ? 1 : 0,
    input.active ? 1 : 0,
  ];
  if (input.id) {
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE accounts SET nrp = ?, name = ?, department = ?, phone = ?, role = ?, covers_hc = ?, covers_ga = ?, active = ? WHERE id = ?"
      ).bind(...values, input.id),
      ...(input.active
        ? []
        : [
            env.DB.prepare("DELETE FROM sessions WHERE account_id = ?").bind(
              input.id
            ),
          ]),
    ]);
    return null;
  }
  const pin = randomPin();
  await env.DB.prepare(
    `INSERT INTO accounts (nrp, name, department, phone, role, covers_hc, covers_ga, active, pin_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(...values, await hashPin(pin, env.PIN_PEPPER), Date.now())
    .run();
  return pin;
}

export async function resetPin(accountId: number) {
  const pin = randomPin();
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE accounts SET pin_hash = ?, must_change_pin = 1, failed_attempts = 0, locked_until = NULL WHERE id = ?"
    ).bind(await hashPin(pin, env.PIN_PEPPER), accountId),
    env.DB.prepare("DELETE FROM sessions WHERE account_id = ?").bind(accountId),
  ]);
  return pin;
}
