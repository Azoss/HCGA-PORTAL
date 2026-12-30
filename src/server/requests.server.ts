import { env } from "cloudflare:workers";
import { notFound } from "@tanstack/react-router";
import type { Action, RequestAccess, Status, Unit, Viewer } from "@/lib/domain";
import {
  AUTO_CLOSE_DAYS,
  availableActions,
  canView,
  DAY,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  nextStatus,
  noteIsRequired,
} from "@/lib/domain";
import type { NotificationKind } from "@/lib/notifications";
import { UserError } from "./errors";

export interface RequestSummary extends RequestAccess {
  category: string;
  createdAt: number;
  description: string;
  dueAt: number;
  id: number;
  location: string;
  number: string;
  picName: string | null;
  rating: number | null;
  requesterDepartment: string;
  requesterName: string;
  requesterPhone: string;
  resolvedAt: number | null;
  updatedAt: number;
}

const SELECT_REQUEST = `
  SELECT r.id, r.number, r.unit, r.status, r.description, r.location, r.rating,
    r.requester_id AS requesterId, r.pic_id AS picId,
    r.created_at AS createdAt, r.updated_at AS updatedAt, r.due_at AS dueAt, r.resolved_at AS resolvedAt,
    c.name AS category, q.name AS requesterName, q.department AS requesterDepartment, q.phone AS requesterPhone,
    p.name AS picName
  FROM requests r
  JOIN categories c ON c.id = r.category_id
  JOIN accounts q ON q.id = r.requester_id
  LEFT JOIN accounts p ON p.id = r.pic_id`;

export async function listOwnRequests(viewer: Viewer, limit = 200) {
  const { results } = await env.DB.prepare(
    `${SELECT_REQUEST} WHERE r.requester_id = ? ORDER BY r.created_at DESC LIMIT ?`
  )
    .bind(viewer.id, limit)
    .all<RequestSummary>();
  return results;
}

/** Unfinished work plus what finished recently: everything in a GL's units, or a PIC's own assignments. */
export async function listBoard(viewer: Viewer) {
  const { results } = await env.DB.prepare(
    `${SELECT_REQUEST}
     WHERE r.unit IN (SELECT value FROM json_each(?1))
       AND (?2 = 'gl' OR r.pic_id = ?3)
       AND (r.status NOT IN ('closed', 'rejected') OR r.updated_at > ?4)
     ORDER BY r.due_at LIMIT 1000`
  )
    .bind(
      JSON.stringify(viewer.units),
      viewer.role,
      viewer.id,
      Date.now() - 14 * DAY
    )
    .all<RequestSummary>();
  return results;
}

/** Hidden and missing requests look the same, so numbers cannot be probed. */
async function findRequest(viewer: Viewer, number: string) {
  const request = await env.DB.prepare(`${SELECT_REQUEST} WHERE r.number = ?`)
    .bind(number)
    .first<RequestSummary>();
  if (!(request && canView(viewer, request))) {
    throw notFound();
  }
  return request;
}

/** People who can take work for a unit. */
export async function listPics(unit: Unit) {
  const { results } = await env.DB.prepare(
    `SELECT id, name, department FROM accounts
     WHERE active = 1 AND role IN ('pic', 'gl') AND ${unit === "HC" ? "covers_hc" : "covers_ga"} = 1
     ORDER BY name`
  ).all<{ department: string; id: number; name: string }>();
  return results;
}

export async function getRequestDetail(viewer: Viewer, number: string) {
  const request = await findRequest(viewer, number);
  const actions = availableActions(viewer, request);
  const [events, photos, pics] = await Promise.all([
    env.DB.prepare(
      `SELECT e.id, e.action, e.from_status AS fromStatus, e.to_status AS toStatus, e.note,
         e.created_at AS createdAt, a.name AS actorName, p.name AS picName
       FROM request_events e LEFT JOIN accounts a ON a.id = e.actor_id LEFT JOIN accounts p ON p.id = e.pic_id
       WHERE e.request_id = ? ORDER BY e.id`
    )
      .bind(request.id)
      .all<{
        action: string;
        actorName: string | null;
        createdAt: number;
        fromStatus: Status | null;
        id: number;
        note: string;
        picName: string | null;
        toStatus: Status;
      }>(),
    env.DB.prepare("SELECT id FROM photos WHERE request_id = ?")
      .bind(request.id)
      .all<{ id: string }>(),
    actions.includes("assign") ? listPics(request.unit) : [],
    env.DB.prepare(
      "UPDATE notifications SET read_at = ? WHERE account_id = ? AND request_id = ? AND read_at IS NULL"
    )
      .bind(Date.now(), viewer.id, request.id)
      .run(),
  ]);
  return {
    actions,
    events: events.results,
    photos: photos.results.map((photo) => photo.id),
    pics,
    request,
  };
}

async function glIds(unit: Unit) {
  const { results } = await env.DB.prepare(
    `SELECT id FROM accounts WHERE active = 1 AND role = 'gl' AND ${unit === "HC" ? "covers_hc" : "covers_ga"} = 1`
  ).all<{ id: number }>();
  return results.map((row) => row.id);
}

/** Reads the real file type from its first bytes instead of trusting the browser. */
function imageType(bytes: Uint8Array) {
  const starts = (...signature: number[]) =>
    signature.every((byte, index) => bytes[index] === byte);
  if (starts(0xff, 0xd8, 0xff)) {
    return "image/jpeg";
  }
  if (starts(0x89, 0x50, 0x4e, 0x47)) {
    return "image/png";
  }
  if (
    starts(0x52, 0x49, 0x46, 0x46) &&
    new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

async function storePhotos(submissionId: string, files: File[]) {
  if (files.length > MAX_PHOTOS) {
    throw new UserError(`Add up to ${MAX_PHOTOS} photos.`);
  }
  const photos = await Promise.all(
    files.map(async (file) => {
      if (file.size > MAX_PHOTO_BYTES) {
        throw new UserError("Each photo must be smaller than 5 MB.");
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      const contentType = imageType(bytes);
      if (!contentType) {
        throw new UserError("Photos must be JPEG, PNG or WebP files.");
      }
      const id = crypto.randomUUID();
      return { bytes, contentType, id, key: `requests/${submissionId}/${id}` };
    })
  );
  await Promise.all(
    photos.map((photo) =>
      env.PHOTOS.put(photo.key, photo.bytes, {
        httpMetadata: { contentType: photo.contentType },
      })
    )
  );
  return photos;
}

export async function createRequest(
  viewer: Viewer,
  input: {
    categoryId: number;
    description: string;
    location: string;
    photos: File[];
    submissionId: string;
  }
) {
  const findSubmitted = () =>
    env.DB.prepare(
      "SELECT number FROM requests WHERE submission_id = ? AND requester_id = ?"
    )
      .bind(input.submissionId, viewer.id)
      .first<{ number: string }>();
  const alreadySubmitted = await findSubmitted();
  if (alreadySubmitted) {
    return alreadySubmitted.number;
  }

  const category = await env.DB.prepare(
    `SELECT c.unit, c.target_days AS targetDays,
       CASE WHEN c.direct_to_pic = 1 AND p.active = 1 AND p.role IN ('pic', 'gl')
         AND CASE c.unit WHEN 'HC' THEN p.covers_hc ELSE p.covers_ga END = 1 THEN p.id END AS picId
     FROM categories c LEFT JOIN accounts p ON p.id = c.default_pic_id
     WHERE c.id = ? AND c.active = 1`
  )
    .bind(input.categoryId)
    .first<{ picId: number | null; targetDays: number; unit: Unit }>();
  if (!category) {
    throw new UserError(
      "That category is no longer available. Choose another."
    );
  }
  const { picId, unit } = category;
  if (unit === "GA" && !input.location) {
    throw new UserError("Enter the location so the team can find it.");
  }

  const photos =
    unit === "GA" ? await storePhotos(input.submissionId, input.photos) : [];
  const now = Date.now();
  const recipients = (await glIds(unit)).filter(
    (id) => id !== viewer.id && id !== picId
  );
  const requestId = "(SELECT id FROM requests WHERE submission_id = ?1)";
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO requests (submission_id, unit, category_id, requester_id, pic_id, description, location, status, created_at, updated_at, due_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?)`
    ).bind(
      input.submissionId,
      unit,
      input.categoryId,
      viewer.id,
      picId,
      input.description,
      unit === "GA" ? input.location : "",
      now,
      now,
      now + category.targetDays * DAY
    ),
    env.DB.prepare(
      `INSERT INTO request_events (request_id, actor_id, action, to_status, created_at)
       VALUES (${requestId}, ?2, 'submit', 'new', ?3)`
    ).bind(input.submissionId, viewer.id, now),
    env.DB.prepare(
      `INSERT INTO notifications (account_id, request_id, kind, created_at)
       SELECT value, ${requestId}, 'submitted', ?2 FROM json_each(?3)`
    ).bind(input.submissionId, now, JSON.stringify(recipients)),
    ...(picId && picId !== viewer.id
      ? [
          env.DB.prepare(
            `INSERT INTO notifications (account_id, request_id, kind, created_at) VALUES (?2, ${requestId}, 'assigned', ?3)`
          ).bind(input.submissionId, picId, now),
        ]
      : []),
    ...photos.map((photo) =>
      env.DB.prepare(
        `INSERT INTO photos (id, request_id, object_key, content_type) VALUES (?2, ${requestId}, ?3, ?4)`
      ).bind(input.submissionId, photo.id, photo.key, photo.contentType)
    ),
  ]);
  const created = await findSubmitted();
  if (!created) {
    throw new Error("Request missing after insert");
  }
  return created.number;
}

interface Notice {
  kind: NotificationKind;
  to: number[];
}

async function noticesFor(
  action: Action,
  request: RequestSummary,
  viewer: Viewer,
  after: { picId: number | null; status: Status }
): Promise<Notice[]> {
  const requester = [request.requesterId];
  const pic = after.picId ? [after.picId] : [];
  switch (action) {
    case "assign":
      return [
        { kind: "assigned", to: pic },
        {
          kind: "in_progress",
          to: after.status === request.status ? [] : requester,
        },
      ];
    case "start":
    case "resume":
      return [{ kind: "in_progress", to: requester }];
    case "ask_info":
      return [{ kind: "waiting_info", to: requester }];
    case "resolve":
      return [{ kind: "resolved", to: requester }];
    case "reject":
      return [{ kind: "rejected", to: [...new Set([...requester, ...pic])] }];
    case "confirm":
      return [{ kind: "closed", to: pic }];
    case "reopen":
      return [
        {
          kind: "reopened",
          to: [...new Set([...pic, ...(await glIds(request.unit))])],
        },
      ];
    case "reply":
      return [
        {
          kind: "replied",
          to:
            viewer.id === request.requesterId
              ? pic
              : [...new Set([...requester, ...pic])],
        },
      ];
    default:
      return [];
  }
}

export async function performAction(
  viewer: Viewer,
  input: {
    action: Action;
    note: string;
    number: string;
    picId?: number;
    rating?: number;
  }
) {
  const { action, note } = input;
  const request = await findRequest(viewer, input.number);
  if (!availableActions(viewer, request).includes(action)) {
    throw new UserError(
      "This request has changed. Refresh the page to see its current status."
    );
  }
  if (noteIsRequired(action) && !note) {
    throw new UserError("Write a short note first.");
  }
  let { picId } = request;
  if (action === "assign") {
    const pics = await listPics(request.unit);
    if (!pics.some((pic) => pic.id === input.picId)) {
      throw new UserError("Choose a PIC who handles this type of request.");
    }
    if (request.status !== "new" && input.picId === picId) {
      throw new UserError("This PIC already has the request.");
    }
    picId = input.picId ?? null;
  }

  const status = nextStatus(action, request, viewer.id);
  const now = Date.now();
  const notices = await noticesFor(action, request, viewer, { picId, status });
  const recipients = notices.flatMap((notice) =>
    notice.to
      .filter((id) => id !== viewer.id)
      .map((id) => ({ id, kind: notice.kind }))
  );
  // One transaction: the history and notifications are written only if nobody changed the request first.
  const [updated] = await env.DB.batch([
    env.DB.prepare(
      `UPDATE requests SET status = ?1, pic_id = ?2, updated_at = ?3,
         started_at = CASE WHEN ?1 = 'in_progress' THEN COALESCE(started_at, ?3) ELSE started_at END,
         resolved_at = CASE WHEN ?1 = 'resolved' THEN ?3 WHEN ?1 = 'closed' THEN resolved_at END,
         closed_at = CASE WHEN ?1 IN ('closed', 'rejected') THEN ?3 END,
         rating = ?4
       WHERE id = ?5 AND status = ?6 AND pic_id IS ?7`
    ).bind(
      status,
      picId,
      now,
      action === "confirm" ? (input.rating ?? null) : null,
      request.id,
      request.status,
      request.picId
    ),
    env.DB.prepare(
      `INSERT INTO request_events (request_id, actor_id, action, from_status, to_status, note, created_at, pic_id)
       SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() > 0`
    ).bind(
      request.id,
      viewer.id,
      action,
      request.status,
      status,
      note,
      now,
      action === "assign" ? picId : null
    ),
    env.DB.prepare(
      `INSERT INTO notifications (account_id, request_id, kind, created_at)
       SELECT value ->> 'id', ?1, value ->> 'kind', ?2 FROM json_each(?3) WHERE changes() > 0`
    ).bind(request.id, now, JSON.stringify(recipients)),
  ]);
  if (!updated?.meta.changes) {
    throw new UserError(
      "Someone else just updated this request. Refresh the page and try again."
    );
  }
}

export async function readPhoto(viewer: Viewer, photoId: string) {
  const photo = await env.DB.prepare(
    `SELECT f.object_key AS objectKey, f.content_type AS contentType,
       r.requester_id AS requesterId, r.pic_id AS picId, r.unit, r.status
     FROM photos f JOIN requests r ON r.id = f.request_id WHERE f.id = ?`
  )
    .bind(photoId)
    .first<RequestAccess & { contentType: string; objectKey: string }>();
  if (!(photo && canView(viewer, photo))) {
    return null;
  }
  const object = await env.PHOTOS.get(photo.objectKey);
  return object ? { body: object.body, contentType: photo.contentType } : null;
}

/** Runs every hour from the cron trigger. */
export async function runHousekeeping(now: number) {
  const cutoff = now - AUTO_CLOSE_DAYS * DAY;
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO request_events (request_id, action, from_status, to_status, created_at)
       SELECT id, 'auto_close', 'resolved', 'closed', ?1 FROM requests WHERE status = 'resolved' AND resolved_at <= ?2`
    ).bind(now, cutoff),
    env.DB.prepare(
      `INSERT INTO notifications (account_id, request_id, kind, created_at)
       SELECT requester_id, id, 'closed', ?1 FROM requests WHERE status = 'resolved' AND resolved_at <= ?2`
    ).bind(now, cutoff),
    env.DB.prepare(
      "UPDATE requests SET status = 'closed', closed_at = ?1, updated_at = ?1 WHERE status = 'resolved' AND resolved_at <= ?2"
    ).bind(now, cutoff),
    env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now),
  ]);
}
