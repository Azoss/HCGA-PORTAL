/**
 * Writes seed/local.sql with made-up people and requests for local work and tests.
 * Never apply it to a database that holds real employees: the PINs are public.
 */
import { write } from "bun";
import { hashPin } from "../src/server/pin";

const pepper = process.env.PIN_PEPPER;
if (!pepper) {
  throw new Error(
    "PIN_PEPPER is missing. Copy .dev.vars.example to .dev.vars."
  );
}

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const DEMO_PIN = "246810";
const quote = (value: number | string | null) =>
  typeof value === "string"
    ? `'${value.replaceAll("'", "''")}'`
    : String(value);
const row = (...values: (number | string | null)[]) =>
  `(${values.map(quote).join(", ")})`;

const people: [string, string, string, string, number, number, number][] = [
  ["10001", "Raka Pratama", "Production", "employee", 0, 0, 0],
  ["10002", "Sari Lestari", "Engineering", "employee", 0, 0, 0],
  ["20001", "Dewi Anggraini", "HCGA", "pic", 1, 0, 0],
  ["20002", "Bagus Santoso", "HCGA", "pic", 0, 1, 0],
  ["30001", "Hendra Wijaya", "HCGA", "gl", 1, 1, 0],
  ["30002", "Maya Kusuma", "HCGA", "gl", 0, 1, 0],
  ["90001", "Putri Handayani", "HCGA", "admin", 0, 0, 0],
  ["10003", "Joko Susilo", "Plant", "employee", 0, 0, 1],
];
const accounts = await Promise.all(
  people.map(async ([nrp, name, department, role, hc, ga, change], index) =>
    row(
      index + 1,
      nrp,
      name,
      department,
      "",
      role,
      hc,
      ga,
      await hashPin(DEMO_PIN, pepper),
      change,
      now
    )
  )
);

// unit, category, requester, PIC, status, days since sent, days until due, description, location
const requests: [
  string,
  string,
  number,
  number | null,
  string,
  number,
  number,
  string,
  string,
][] = [
  [
    "GA",
    "Mess and room repair",
    1,
    null,
    "new",
    0,
    2,
    "The air conditioner in my room is leaking onto the floor.",
    "Mess B, room 12",
  ],
  [
    "GA",
    "Vehicle and transport",
    2,
    null,
    "new",
    3,
    -1,
    "Two people need transport to the airport on Friday morning.",
    "Main office",
  ],
  [
    "GA",
    "Office facilities",
    2,
    4,
    "in_progress",
    4,
    -2,
    "The meeting room projector no longer turns on.",
    "Engineering office",
  ],
  [
    "HC",
    "Employment letter",
    2,
    3,
    "in_progress",
    1,
    2,
    "I need an employment letter for a bank application.",
    "",
  ],
  [
    "HC",
    "Employee data update",
    1,
    3,
    "waiting_info",
    2,
    1,
    "Please update my home address and emergency contact.",
    "",
  ],
  [
    "GA",
    "Cleaning",
    1,
    4,
    "resolved",
    2,
    -1,
    "The laundry area needs cleaning after the pipe repair.",
    "Mess A, laundry",
  ],
];
const sql = [
  `INSERT INTO accounts (id, nrp, name, department, phone, role, covers_hc, covers_ga, pin_hash, must_change_pin, created_at) VALUES\n${accounts.join(",\n")};`,
  "UPDATE categories SET default_pic_id = 4 WHERE name IN ('Cleaning', 'Supplies');",
  ...requests.map(
    (
      [
        unit,
        category,
        requester,
        pic,
        status,
        sentAgo,
        dueIn,
        description,
        location,
      ],
      index
    ) => {
      const sent = now - sentAgo * DAY;
      return `INSERT INTO requests (id, submission_id, unit, category_id, requester_id, pic_id, status, description, location, created_at, updated_at, due_at, resolved_at)
SELECT ${index + 1}, 'demo-${index + 1}', '${unit}', id, ${requester}, ${pic}, '${status}', ${quote(description)}, ${quote(location)}, ${sent}, ${now}, ${now + dueIn * DAY}, ${status === "resolved" ? now : null} FROM categories WHERE name = ${quote(category)};
INSERT INTO request_events (request_id, actor_id, action, to_status, created_at) VALUES (${index + 1}, ${requester}, 'submit', 'new', ${sent});`;
    }
  ),
  "INSERT INTO request_events (request_id, actor_id, action, from_status, to_status, note, created_at, pic_id) VALUES " +
    [
      row(
        3,
        5,
        "assign",
        "new",
        "in_progress",
        "Please check it before Monday's meeting.",
        now - 3 * DAY,
        4
      ),
      row(4, 5, "assign", "new", "in_progress", "", now - DAY, 3),
      row(5, 5, "assign", "new", "in_progress", "", now - 2 * DAY, 3),
      row(
        5,
        3,
        "ask_info",
        "in_progress",
        "waiting_info",
        "Please send the name and phone number of your emergency contact.",
        now - DAY,
        null
      ),
      row(6, 4, "start", "new", "in_progress", "", now - DAY, null),
      row(
        6,
        4,
        "resolve",
        "in_progress",
        "resolved",
        "Cleaned and dried this morning.",
        now,
        null
      ),
    ].join(", ") +
    ";",
  `INSERT INTO notifications (account_id, request_id, kind, created_at) VALUES ${[
    row(1, 5, "waiting_info", now - DAY),
    row(1, 6, "resolved", now),
    row(5, 1, "submitted", now),
    row(6, 1, "submitted", now),
  ].join(", ")};`,
  `INSERT INTO announcements (title, body, starts_at, ends_at) VALUES ${row("Water supply maintenance", "Water in Mess A is off on Saturday from 09:00 to 12:00. Please store water the night before.", now - DAY, now + 7 * DAY)};`,
].join("\n");

await write("seed/local.sql", `${sql}\n`);
console.log(`Demo accounts use PIN ${DEMO_PIN}.`);
