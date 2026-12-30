import { createFileRoute, useRouter } from "@tanstack/react-router";
import { ImagePlus, X } from "lucide-react";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { FormError, useSubmit } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { TextArea } from "@/components/ui/text-area";
import { TextField } from "@/components/ui/text-field";
import { getCategories } from "@/functions/portal";
import { createRequestFn } from "@/functions/requests";
import type { Unit } from "@/lib/domain";
import { MAX_PHOTOS } from "@/lib/domain";
import { shrinkPhoto } from "@/lib/shrink-photo";

export const Route = createFileRoute("/_app/requests/new")({
  component: NewRequestPage,
  loader: () => getCategories(),
  validateSearch: (
    search: Record<string, unknown>
  ): { category?: number; unit?: Unit } => ({
    category: Number(search.category) || undefined,
    unit:
      search.unit === "GA" || search.unit === "HC" ? search.unit : undefined,
  }),
});

function PhotoPicker({
  onChange,
  photos,
}: {
  onChange: (photos: File[]) => void;
  photos: File[];
}) {
  const [previews, setPreviews] = useState<string[]>([]);
  useEffect(() => {
    const urls = photos.map((photo) => URL.createObjectURL(photo));
    setPreviews(urls);
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [photos]);
  return (
    <div className="field">
      <span className="field-label">
        Photos <span className="meta">Optional, up to {MAX_PHOTOS}</span>
      </span>
      <div className="photos">
        {previews.map((url, index) => (
          <div className="photo" key={url}>
            <img
              alt={`Attachment ${index + 1}`}
              height={96}
              src={url}
              width={96}
            />
            <button
              aria-label={`Remove photo ${index + 1}`}
              onClick={() =>
                onChange(photos.filter((_, position) => position !== index))
              }
              type="button"
            >
              <X aria-hidden="true" size={16} />
            </button>
          </div>
        ))}
        {photos.length < MAX_PHOTOS && (
          <label className="photo-add">
            <ImagePlus aria-hidden="true" size={22} />
            Add photo
            <input
              accept="image/*"
              multiple
              onChange={async (event) => {
                const picked = [...(event.target.files ?? [])];
                event.target.value = "";
                const small = await Promise.all(picked.map(shrinkPhoto));
                onChange([...photos, ...small].slice(0, MAX_PHOTOS));
              }}
              type="file"
            />
          </label>
        )}
      </div>
    </div>
  );
}

function NewRequestPage() {
  const router = useRouter();
  const search = Route.useSearch();
  const categories = Route.useLoaderData();
  const { viewer } = Route.useRouteContext();
  const [unit, setUnit] = useState<Unit>(search.unit ?? "GA");
  const [category, setCategory] = useState(
    search.category ? String(search.category) : null
  );
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [submissionId] = useState(() => crypto.randomUUID());
  const { busy, error, setError, submit } = useSubmit();
  const options = categories.filter((item) => item.unit === unit);
  const chosen = options.find((item) => String(item.id) === category);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!chosen) {
      setError("Choose a category.");
      return;
    }
    submit(async () => {
      const form = new FormData();
      form.set("categoryId", String(chosen.id));
      form.set("description", description);
      form.set("location", location);
      form.set("submissionId", submissionId);
      if (unit === "GA") {
        for (const photo of photos) {
          form.append("photos", photo);
        }
      }
      const number = await createRequestFn({ data: form });
      await router.invalidate();
      await router.navigate({
        params: { number },
        replace: true,
        to: "/requests/$number",
      });
    });
  };

  return (
    <div className="page page-narrow">
      <h1>New request</h1>
      <form className="panel stack" onSubmit={onSubmit}>
        <SegmentedControl
          aria-label="Type of support"
          fullWidth
          onChange={(value) => {
            setUnit(value);
            setCategory(null);
          }}
          options={[
            { label: "GA Support", value: "GA" },
            { label: "HC Support", value: "HC" },
          ]}
          size="lg"
          value={unit}
          variant="tray"
        />
        <Select
          hint={
            chosen
              ? `Usually finished within ${chosen.targetDays} ${chosen.targetDays === 1 ? "day" : "days"}.`
              : undefined
          }
          key={unit}
          label="Category"
          onChange={setCategory}
          options={options.map((item) => ({
            label: item.name,
            value: String(item.id),
          }))}
          placeholder="Choose a category"
          size="lg"
          value={category}
        />
        <TextArea
          hint={
            unit === "HC"
              ? "Only you, your PIC and the responsible GL can read this."
              : undefined
          }
          label="What do you need?"
          maxLength={2000}
          minLength={10}
          minRows={4}
          name="description"
          onChange={(event) => setDescription(event.target.value)}
          required
          value={description}
        />
        {unit === "GA" && (
          <>
            <TextField
              label="Location"
              maxLength={120}
              name="location"
              onChange={(event) => setLocation(event.target.value)}
              placeholder="For example Mess B, room 12"
              required
              size="lg"
              value={location}
            />
            <PhotoPicker onChange={setPhotos} photos={photos} />
          </>
        )}
        <p className="identity">
          Sent as <strong>{viewer.name}</strong> · {viewer.nrp} ·{" "}
          {viewer.department}
          {viewer.phone ? ` · ${viewer.phone}` : null}
        </p>
        <FormError message={error} />
        <Button loading={busy} size="lg" type="submit">
          Send request
        </Button>
      </form>
    </div>
  );
}
