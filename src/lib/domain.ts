export const ROLES = ["employee", "pic", "gl", "admin"] as const;
export const UNITS = ["HC", "GA"] as const;
export const STATUSES = [
  "new",
  "in_progress",
  "waiting_info",
  "resolved",
  "closed",
  "rejected",
] as const;
export const ACTIONS = [
  "assign",
  "start",
  "ask_info",
  "resume",
  "resolve",
  "reject",
  "confirm",
  "reopen",
  "reply",
] as const;

export type Role = (typeof ROLES)[number];
export type Unit = (typeof UNITS)[number];
export type Status = (typeof STATUSES)[number];
export type Action = (typeof ACTIONS)[number];

export const DAY = 24 * 60 * 60 * 1000;
export const AUTO_CLOSE_DAYS = 14;
export const MAX_PHOTOS = 3;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const PIN_PATTERN = /^\d{6}$/u;

export const ROLE_LABELS: Record<Role, string> = {
  employee: "Employee",
  pic: "HCGA PIC",
  gl: "GL HCGA",
  admin: "Portal Administrator",
};

export const STATUS_LABELS: Record<Status, string> = {
  new: "New",
  in_progress: "In progress",
  waiting_info: "Waiting for info",
  resolved: "Resolved",
  closed: "Closed",
  rejected: "Rejected",
};

export interface Viewer {
  department: string;
  id: number;
  mustChangePin: boolean;
  name: string;
  nrp: string;
  phone: string;
  role: Role;
  units: Unit[];
}

/** The parts of a request that decide who may see it and what they may do. */
export interface RequestAccess {
  picId: number | null;
  requesterId: number;
  status: Status;
  unit: Unit;
}

const UNFINISHED: Status[] = ["new", "in_progress", "waiting_info"];

export const isStaff = (viewer: Viewer) =>
  viewer.role === "pic" || viewer.role === "gl";

const isRequester = (viewer: Viewer, request: RequestAccess) =>
  request.requesterId === viewer.id;

const isAssignedPic = (viewer: Viewer, request: RequestAccess) =>
  isStaff(viewer) &&
  request.picId === viewer.id &&
  viewer.units.includes(request.unit);

const isResponsibleGl = (viewer: Viewer, request: RequestAccess) =>
  viewer.role === "gl" && viewer.units.includes(request.unit);

export const canView = (viewer: Viewer, request: RequestAccess) =>
  isRequester(viewer, request) ||
  isAssignedPic(viewer, request) ||
  isResponsibleGl(viewer, request);

/** The single rule book for the workflow. The server enforces it and the UI reads it. */
export function availableActions(
  viewer: Viewer,
  request: RequestAccess
): Action[] {
  const { status } = request;
  const actions: Action[] = [];
  if (isAssignedPic(viewer, request)) {
    if (status === "new") {
      actions.push("start");
    }
    if (status === "in_progress") {
      actions.push("resolve", "ask_info");
    }
    if (status === "waiting_info") {
      actions.push("resume");
    }
  }
  if (isResponsibleGl(viewer, request) && UNFINISHED.includes(status)) {
    actions.push("assign", "reject");
  }
  if (isRequester(viewer, request) && status === "resolved") {
    actions.push("confirm", "reopen");
  }
  if (canView(viewer, request) && UNFINISHED.includes(status)) {
    actions.push("reply");
  }
  return actions;
}

/** Where an action leads. Replying to a question puts the request back in progress. */
export function nextStatus(
  action: Action,
  request: RequestAccess,
  actorId: number
): Status {
  switch (action) {
    case "assign":
      return request.status === "new" ? "in_progress" : request.status;
    case "start":
    case "resume":
    case "reopen":
      return "in_progress";
    case "ask_info":
      return "waiting_info";
    case "resolve":
      return "resolved";
    case "reject":
      return "rejected";
    case "confirm":
      return "closed";
    case "reply":
      return request.status === "waiting_info" &&
        request.requesterId === actorId
        ? "in_progress"
        : request.status;
    default:
      return request.status;
  }
}

export const noteIsRequired = (action: Action) =>
  ["ask_info", "reject", "reopen", "reply"].includes(action);

export const isOverdue = (
  request: { dueAt: number; status: Status },
  now: number
) => UNFINISHED.includes(request.status) && now > request.dueAt;
