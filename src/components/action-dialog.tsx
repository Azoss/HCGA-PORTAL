import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { performActionFn } from "@/functions/requests";
import type { Action } from "@/lib/domain";
import { noteIsRequired } from "@/lib/domain";
import { FormError, useSubmit } from "./feedback";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Rating } from "./ui/rating";
import { Select } from "./ui/select";
import { TextArea } from "./ui/text-area";

interface ActionCopy {
  button: string;
  description: string;
  noteLabel: string;
  title: string;
}

export const ACTION_COPY: Record<Action, ActionCopy> = {
  ask_info: {
    button: "Ask for info",
    description: "The request waits until the employee replies.",
    noteLabel: "What do you need to know?",
    title: "Ask the employee for more information",
  },
  assign: {
    button: "Assign PIC",
    description: "The PIC is notified and can start right away.",
    noteLabel: "Note for the PIC",
    title: "Assign a PIC",
  },
  confirm: {
    button: "Confirm it's done",
    description: "This closes the request.",
    noteLabel: "Comment",
    title: "Confirm the work is done",
  },
  reject: {
    button: "Reject",
    description: "The employee sees your reason. This can't be undone.",
    noteLabel: "Reason",
    title: "Reject this request",
  },
  reopen: {
    button: "Not fixed yet",
    description: "The request goes back to the PIC.",
    noteLabel: "What still needs to be done?",
    title: "Send it back to the PIC",
  },
  reply: {
    button: "Reply",
    description: "Everyone working on this request can read it.",
    noteLabel: "Your reply",
    title: "Reply to this request",
  },
  resolve: {
    button: "Mark resolved",
    description: "The employee is asked to confirm the result.",
    noteLabel: "What was done",
    title: "Mark as resolved",
  },
  resume: {
    button: "Resume work",
    description: "Use this if you no longer need an answer.",
    noteLabel: "Note",
    title: "Resume work",
  },
  start: {
    button: "Start work",
    description: "The employee sees that work has begun.",
    noteLabel: "Note",
    title: "Start work",
  },
};

export function ActionDialog({
  action,
  number,
  onClose,
  picId,
  pics,
}: {
  action: Action;
  number: string;
  onClose: () => void;
  picId: number | null;
  pics: { department: string; id: number; name: string }[];
}) {
  const router = useRouter();
  const copy = ACTION_COPY[action];
  const [note, setNote] = useState("");
  const [pic, setPic] = useState(picId ? String(picId) : null);
  const [rating, setRating] = useState<number | null>(null);
  const { busy, error, setError, submit } = useSubmit();
  const required = noteIsRequired(action);

  const save = () => {
    if (action === "assign" && !pic) {
      setError("Choose a PIC.");
      return;
    }
    if (required && !note.trim()) {
      setError("Write a short note first.");
      return;
    }
    submit(async () => {
      await performActionFn({
        data: {
          action,
          note,
          number,
          picId: pic ? Number(pic) : undefined,
          rating: rating ?? undefined,
        },
      });
      await router.invalidate();
      onClose();
    });
  };

  return (
    <Dialog
      description={copy.description}
      footer={
        <>
          <Button onClick={onClose} variant="secondary">
            Cancel
          </Button>
          <Button
            loading={busy}
            onClick={save}
            variant={action === "reject" ? "destructive" : "primary"}
          >
            {copy.button}
          </Button>
        </>
      }
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open
      title={copy.title}
    >
      <div className="stack">
        {action === "assign" && (
          <Select
            hint={
              pics.length === 0
                ? "No active PIC handles this type yet. Ask an administrator to add one."
                : undefined
            }
            label="PIC"
            onChange={setPic}
            options={pics.map((person) => ({
              description: person.department,
              label: person.name,
              value: String(person.id),
            }))}
            placeholder="Choose a PIC"
            size="lg"
            value={pic}
          />
        )}
        {action === "confirm" && (
          <div className="field">
            <span className="field-label" id="rating-label">
              How satisfied are you?
            </span>
            <Rating
              aria-labelledby="rating-label"
              onValueChange={setRating}
              size="lg"
              value={rating}
            />
          </div>
        )}
        <TextArea
          label={copy.noteLabel}
          maxLength={1000}
          minRows={3}
          onChange={(event) => setNote(event.target.value)}
          optional={!required}
          value={note}
        />
        <FormError message={error} />
      </div>
    </Dialog>
  );
}
