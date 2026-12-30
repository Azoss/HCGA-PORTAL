import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  BedDouble,
  FileText,
  Search,
  TicketCheck,
  Utensils,
  Wrench,
} from "lucide-react";
import { useState } from "react";
import { RequestRow } from "@/components/request-parts";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { TextField } from "@/components/ui/text-field";
import { getHome } from "@/functions/portal";
import { formatDate } from "@/lib/format";
import type { Service } from "@/server/portal.server";

export const Route = createFileRoute("/_app/")({
  component: HomePage,
  loader: () => getHome(),
});

const ICONS: Record<string, typeof FileText> = {
  ga: Wrench,
  hc: FileText,
  meals: Utensils,
  room: BedDouble,
  site: TicketCheck,
};

function ServiceTile({ service }: { service: Service }) {
  const Icon = ICONS[service.slug] ?? FileText;
  const body = (
    <>
      <span className="tile-icon">
        <Icon aria-hidden="true" size={22} />
      </span>
      <span className="tile-name">
        {service.name}
        {!service.unit && service.url && (
          <ArrowUpRight aria-label="opens the existing system" size={16} />
        )}
      </span>
      <span className="tile-text">{service.description}</span>
      {service.disruption !== "" && (
        <span className="tile-alert">{service.disruption}</span>
      )}
      {!(service.unit || service.url) && <Badge>Link not set</Badge>}
    </>
  );
  if (service.unit) {
    return (
      <Link className="tile" search={{ unit: service.unit }} to="/requests/new">
        {body}
      </Link>
    );
  }
  return service.url ? (
    <a className="tile" href={service.url} rel="noreferrer" target="_blank">
      {body}
    </a>
  ) : (
    <div className="tile tile-off">{body}</div>
  );
}

function HomePage() {
  const { announcements, categories, requests, services } =
    Route.useLoaderData();
  const { viewer } = Route.useRouteContext();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const matches = (...values: string[]) =>
    values.join(" ").toLowerCase().includes(needle);

  const shownServices = services.filter((service) =>
    matches(service.name, service.description)
  );
  const shownCategories = needle
    ? categories.filter((category) => matches(category.name))
    : [];
  const waiting = requests.filter((request) =>
    ["resolved", "waiting_info"].includes(request.status)
  );
  const recent = requests
    .filter((request) => !waiting.includes(request))
    .slice(0, 3);

  return (
    <div className="page">
      <section className="hero">
        <h1>Hello, {viewer.name.split(" ")[0]}</h1>
        <p>What do you need today?</p>
        <TextField
          aria-label="Search services"
          clearable
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search, for example cleaning or payroll"
          prefix={<Search aria-hidden="true" size={18} />}
          size="lg"
          type="search"
          value={query}
        />
      </section>

      {shownCategories.length > 0 && (
        <section aria-label="Matching request categories" className="chips">
          {shownCategories.map((category) => (
            <Link
              className="chip"
              key={category.id}
              search={{ category: category.id, unit: category.unit }}
              to="/requests/new"
            >
              {category.name}
            </Link>
          ))}
        </section>
      )}
      <section aria-label="Services" className="tiles">
        {shownServices.map((service) => (
          <ServiceTile key={service.id} service={service} />
        ))}
      </section>
      {shownServices.length + shownCategories.length === 0 && (
        <EmptyState
          text="Try another word, or send it to HC or GA Support under Other."
          title="No service matches your search"
        />
      )}

      <div className="home-columns">
        <div>
          {waiting.length > 0 && (
            <section>
              <h2>Waiting for you</h2>
              <ul className="list list-highlight">
                {waiting.map((request) => (
                  <RequestRow key={request.id} request={request} />
                ))}
              </ul>
            </section>
          )}
          <section>
            <div className="section-head">
              <h2>Recent requests</h2>
              <Link className="text-link" to="/requests">
                See all
              </Link>
            </div>
            {recent.length > 0 ? (
              <ul className="list">
                {recent.map((request) => (
                  <RequestRow key={request.id} request={request} />
                ))}
              </ul>
            ) : (
              <EmptyState
                text="Requests you send to HC or GA appear here."
                title="Nothing here yet"
              />
            )}
          </section>
        </div>
        <section>
          <h2>Announcements</h2>
          {announcements.length > 0 ? (
            <div className="list">
              {announcements.map((item) => (
                <article className="announcement" key={item.id}>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                  <p className="meta">{formatDate(item.startsAt)}</p>
                </article>
              ))}
            </div>
          ) : (
            <p className="meta">No announcements right now.</p>
          )}
        </section>
      </div>
    </div>
  );
}
