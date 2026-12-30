import { createFileRoute } from "@tanstack/react-router";
import { getServices } from "@/functions/portal";
import { AUTO_CLOSE_DAYS } from "@/lib/domain";

export const Route = createFileRoute("/_app/help")({
  component: HelpPage,
  loader: () => getServices(),
});

const QUESTIONS = [
  {
    answer:
      "Open HC Support or GA Support on the home page, choose a category and describe what you need. You get a request number right away.",
    question: "How do I send a request?",
  },
  {
    answer:
      "Only you, the PIC working on it and the GL responsible for HC. Notifications show the request number and never its content.",
    question: "Who can read my HC request?",
  },
  {
    answer:
      "The team needs something from you before they can continue. Open the request and choose Reply.",
    question: "What does Waiting for info mean?",
  },
  {
    answer: `Open the request and choose Confirm it's done, or Not fixed yet to send it back. If you don't reply, it closes after ${AUTO_CLOSE_DAYS} days.`,
    question: "My request is resolved. What now?",
  },
  {
    answer:
      "Room Reservation, Meals and Site In/Out are separate systems. The portal opens them in a new tab, and you sign in there as usual.",
    question: "Why do some services open another website?",
  },
  {
    answer:
      "After 5 wrong PINs your account locks for 15 minutes. If you forgot your PIN, ask an HCGA administrator to reset it.",
    question: "I can't sign in.",
  },
];

function HelpPage() {
  const services = Route.useLoaderData();
  return (
    <div className="page page-narrow">
      <h1>Help</h1>
      <section>
        <h2>Common questions</h2>
        <div className="list">
          {QUESTIONS.map((item) => (
            <details className="faq" key={item.question}>
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </div>
      </section>
      <section>
        <h2>Contacts</h2>
        <ul className="list">
          {services.map((service) => (
            <li className="contact" key={service.id}>
              <span>
                <strong>{service.name}</strong>
                <br />
                {service.contactName || "Contact not set yet"}
              </span>
              {service.contactPhone !== "" && (
                <a
                  className="text-link"
                  href={`tel:${service.contactPhone.replace(/[^\d+]/gu, "")}`}
                >
                  {service.contactPhone}
                </a>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
