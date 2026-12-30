/** Western Indonesian Time. Fixed so the server and every phone show the same time. */
const TIME_ZONE = "Asia/Jakarta";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: TIME_ZONE,
  year: "numeric",
});
const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  month: "short",
  timeZone: TIME_ZONE,
});

export const formatDate = (time: number) => dateFormat.format(time);
export const formatDateTime = (time: number) => dateTimeFormat.format(time);

/** Dates in forms are site days: they start and end at midnight Western Indonesian Time. */
export const toDateInput = (time: number) =>
  new Date(time + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
export const startOfDay = (date: string) =>
  Date.parse(`${date}T00:00:00+07:00`);
export const endOfDay = (date: string) =>
  Date.parse(`${date}T23:59:59.999+07:00`);
