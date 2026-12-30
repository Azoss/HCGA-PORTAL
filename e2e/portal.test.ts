import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import type { Subprocess } from "bun";
import { Person, runHousekeepingIn, startPortal, URL_ROOT } from "./portal";

const PHOTO = "e2e/photo.png";
const HC_SECRET = "My salary slip for November shows the wrong overtime.";

let server: Subprocess;
const present: Person[] = [];
const person = (nrp: string) => {
  const someone = new Person(nrp);
  present.push(someone);
  return someone;
};
const raka = () => person("10001").arrive();
const sari = () => person("10002").arrive();
const dewi = () => person("20001").arrive();
const bagus = () => person("20002").arrive();
const hendra = () => person("30001").arrive();
const maya = () => person("30002").arrive();
const putri = () => person("90001").arrive();

beforeAll(async () => {
  server = await startPortal();
}, 90_000);
afterEach(async () => {
  await Promise.all(present.splice(0).map((someone) => someone.leave()));
});
afterAll(() => server?.kill());

async function send(
  who: Person,
  unit: "GA" | "HC",
  category: string,
  description: string,
  photo?: string
) {
  await who.open(`/requests/new?unit=${unit}`);
  await who.choose("Category", category);
  await who.fill("What do you need?", description);
  if (unit === "GA") {
    await who.fill("Location", "Mess B, room 12");
  }
  if (photo) {
    await who.run("upload", "input[type=file]", photo);
    await who.run("wait", "img[alt='Attachment 1']");
  }
  await who.click("Send request");
  return who.requestNumber();
}

test("a new account gets a temporary PIN, must replace it, and locks after five wrong PINs", async () => {
  const admin = await putri();
  await admin.open("/settings");
  await admin.click("Accounts", "radio");
  await admin.click("New account");
  await admin.fill("NRP", "10009");
  await admin.fill("Full name", "Tono Test");
  await admin.fill("Department", "Plant");
  await admin.click("Save");
  await admin.run("wait", ".temporary-pin");
  const temporary = await admin.run("get", "text", ".temporary-pin");

  const tono = person("10009");
  await tono.signIn(temporary);
  await tono.see("Choose your own PIN");
  await tono.open("/requests");
  await tono.see("Choose your own PIN");
  const change = async (pin: string) => {
    await tono.fill("Current PIN", temporary);
    await tono.fill("New PIN", pin);
    await tono.fill("Repeat new PIN", pin);
    await tono.click("Save PIN");
  };
  await change("111111");
  await tono.see("too easy to guess");
  await change("582047");
  await tono.see("What do you need today?");

  await tono.run("cookies", "clear");
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await tono.signIn("999999");
    await tono.see("don't match");
  }
  await tono.signIn("582047");
  await tono.see("don't match");
  expect(await tono.run("get", "url")).toContain("/login");
});

test("a GA request goes from sent to closed, including a question and a return", async () => {
  const [requester, gl, pic, outsider, admin] = await Promise.all([
    raka(),
    hendra(),
    bagus(),
    sari(),
    putri(),
  ]);
  const number = await send(
    requester,
    "GA",
    "Mess and room repair",
    "The shower drain in my room is blocked.",
    PHOTO
  );
  const page = `/requests/${number}`;
  await requester.see("The shower drain");
  const photo = await requester.evaluate<string>(
    "new URL(document.querySelector('.photo img').src).pathname"
  );
  expect(await requester.status(photo)).toBe(200);
  expect(await outsider.status(photo)).toBe(404);
  expect(await admin.status(photo)).toBe(404);

  await gl.open(page);
  await gl.click("Assign PIC");
  await gl.choose("PIC", "Bagus Santoso");
  await gl.click("Assign PIC");
  await gl.see("assigned Bagus Santoso");

  await pic.open(page);
  await pic.click("Ask for info");
  await pic.fill("What do you need to know?", "When can we come in?");
  await pic.click("Ask for info");
  await pic.see("Waiting for info");

  await requester.open(page);
  await requester.see("When can we come in?");
  await requester.click("Reply");
  await requester.fill("Your reply", "Any time after 17:00.");
  await requester.click("Reply");
  await requester.see("In progress");

  const resolve = async () => {
    await pic.open(page);
    await pic.click("Mark resolved");
    await pic.click("Mark resolved");
    await pic.see("marked it resolved");
    await pic.run("wait", "--fn", "!document.querySelector('dialog[open]')");
  };
  await resolve();
  await requester.open(page);
  await requester.click("Not fixed yet");
  await requester.fill("What still needs to be done?", "It is still slow.");
  await requester.click("Not fixed yet");
  await requester.see("said it isn't fixed yet");
  await resolve();
  await requester.open(page);
  await requester.click("Confirm it's done");
  await requester.run("find", "nth", "3", "dialog [role=radio]", "click");
  await requester.click("Confirm it's done");
  await requester.see("Satisfaction");
  expect(
    await requester.evaluate<string>(
      "document.querySelector('.facts [role=img]').getAttribute('aria-label')"
    )
  ).toContain("4");
  expect(await requester.text()).toContain("Closed");
});

test("an HC request stays between the requester, the PIC and the GL for HC", async () => {
  const [requester, gl, gaGl, admin, colleague, gaPic] = await Promise.all([
    sari(),
    hendra(),
    maya(),
    putri(),
    raka(),
    bagus(),
  ]);
  const number = await send(requester, "HC", "Payroll and benefits", HC_SECRET);
  const page = `/requests/${number}`;

  await gl.open("/notifications");
  await gl.see(number);
  expect(await gl.text()).not.toContain("salary");
  await gl.open("/board");
  await gl.see(number);
  // Loading from the board makes a server call that others can try to repeat.
  await gl.run("find", "text", number, "click");
  await gl.requestNumber();
  await gl.see("sent the request");
  const call = await gl.evaluate<string>(
    `performance.getEntriesByType("resource").map((e) => e.name).filter((n) => n.includes("_serverFn") && decodeURIComponent(n).includes("${number}")).at(-1) ?? ""`
  );
  expect(call).toContain("_serverFn");
  const repeat = (who: Person) =>
    who.evaluate<string>(
      `fetch(${JSON.stringify(call)}, { headers: { "x-tsr-serverFn": "true", accept: "application/x-tss-framed, application/x-ndjson, application/json" } }).then((r) => r.text())`
    );
  expect(await repeat(gl)).toContain("salary");

  await Promise.all(
    [gaGl, admin, colleague, gaPic].map(async (who) => {
      await who.open(page);
      await who.see("Page not found");
      expect(await who.text()).not.toContain("salary");
      expect(await repeat(who)).not.toContain("salary");
    })
  );
  await gaGl.open("/board");
  await gaGl.see("GA-00001");
  expect(await gaGl.text()).not.toContain("HC-0");
});

test("a rejection needs a reason, and nobody can act on an outdated page", async () => {
  const [requester, first, second] = await Promise.all([
    raka(),
    hendra(),
    maya(),
  ]);
  const number = await send(
    requester,
    "GA",
    "Vehicle and transport",
    "I need a car for a private trip."
  );
  const page = `/requests/${number}`;
  await Promise.all([first.open(page), second.open(page)]);
  await second.click("Assign PIC");
  await second.choose("PIC", "Bagus Santoso");

  await first.click("Reject");
  await first.click("Reject");
  await first.see("Write a short note first");
  await first.fill("Reason", "Cars are for work only.");
  await first.click("Reject");
  await first.see("rejected the request");

  await second.click("Assign PIC");
  await second.see("This request has changed");
  await requester.open(page);
  await requester.see("Cars are for work only.");
});

test("cleaning goes straight to its PIC, and closes by itself after 14 days", async () => {
  const [requester, pic, gl] = await Promise.all([raka(), bagus(), hendra()]);
  const number = await send(
    requester,
    "GA",
    "Cleaning",
    "The corridor floor is muddy after the rain."
  );
  const page = `/requests/${number}`;
  await requester.see("Bagus Santoso");
  await pic.open(page);
  await pic.click("Start work");
  await pic.click("Start work");
  await pic.see("started work");
  await pic.click("Mark resolved");
  await pic.click("Mark resolved");
  await pic.see("marked it resolved");

  // The job also removes expired sessions, so everyone has to sign in again.
  await runHousekeepingIn(13);
  await requester.arrive();
  await requester.open(page);
  await requester.see("Please confirm the result by");
  await runHousekeepingIn(15);
  await gl.arrive();
  await gl.open(page);
  await gl.see("Closed automatically after 14 days");
});

test("the GL assigns by dragging a card, and a PIC sees only their own work", async () => {
  const [gl, pic] = await Promise.all([hendra(), dewi()]);
  await gl.run("set", "viewport", "1366", "768");
  await gl.open("/board");
  await gl.see("GA-00001");
  expect(
    await gl.evaluate<boolean>(
      "(() => { const b = document.querySelector('.board'); return b.scrollWidth <= b.clientWidth; })()"
    )
  ).toBe(true);
  expect(
    await gl.evaluate<number>(
      "document.querySelectorAll('.board-card[data-overdue=true]').length"
    )
  ).toBeGreaterThan(0);
  await gl.run(
    "drag",
    "a[href='/requests/GA-00001']",
    "section[aria-label='In progress']"
  );
  await gl.see("The PIC is notified");
  await gl.choose("PIC", "Bagus Santoso");
  await gl.click("Assign PIC");
  await gl.run(
    "wait",
    "section[aria-label='In progress'] a[href='/requests/GA-00001']"
  );
  await pic.open("/board");
  await pic.see("HC-00004");
  expect(await pic.text()).not.toContain("GA-0");
});

test("an administrator sets links and disruptions, and deactivating signs people out", async () => {
  const [admin, employee] = await Promise.all([putri(), sari()]);
  await employee.see("Link not set");
  await admin.open("/settings");
  await admin.click("Edit Room Reservation");
  await admin.fill("Link to the existing system", "javascript:alert(1)");
  await admin.click("Save");
  await admin.run("wait", ".form-error");
  await admin.fill("Link to the existing system", "https://example.com/cico");
  await admin.fill("Disruption message", "Check-in is slow today.");
  await admin.click("Save");
  await admin.see("https://example.com/cico");

  await employee.open("/");
  await employee.see("Check-in is slow today.");
  await employee.run("wait", "a[href='https://example.com/cico']");
  await employee.open("/settings");
  await employee.see("What do you need today?");
  await employee.open("/board");
  await employee.see("What do you need today?");

  await admin.click("Accounts", "radio");
  await admin.click("Edit Sari Lestari");
  await admin.run("find", "label", "Active", "click");
  await admin.click("Save");
  await admin.see("Inactive");
  await employee.open("/requests");
  await employee.see("Forgot your PIN?");
});

test("phones get full-size controls and no sideways scrolling", async () => {
  const employee = person("10001");
  await employee.run("set", "device", "iPhone 12");
  await employee.arrive();
  for (const path of ["/", "/requests", "/requests/new", "/help"]) {
    await employee.open(path);
    await employee.run("wait", "h1");
    expect(
      await employee.evaluate<number>(
        "document.documentElement.scrollWidth - innerWidth"
      )
    ).toBeLessThanOrEqual(0);
  }
  await employee.open("/requests/new");
  await employee.run("wait", "form");
  expect(
    await employee.evaluate<string[]>(
      "[...document.querySelectorAll('form button[type=submit], form [role=combobox], .nav a, .icon-link')].filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.outerHTML.slice(0, 80) + e.getBoundingClientRect().height)"
    )
  ).toEqual([]);
});

test("requests from other websites are refused", async () => {
  const response = await fetch(`${URL_ROOT}/login`, {
    headers: { Origin: "https://example.com" },
    method: "POST",
  });
  expect(response.status).toBe(403);
});
