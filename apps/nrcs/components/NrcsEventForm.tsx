import {eventEditorState} from '../../../lib/eventPresentation';
import NrcsEventChamberFields from "./NrcsEventChamberFields";
import type { ChamberAssignment, ChamberCatalog } from "@/lib/chamberHighlights";
import Link from "next/link";
import ContentTaxonomyFields from "./ContentTaxonomyFields";
import type { ContentTaxonomy } from "../../../lib/contentTaxonomy";
import type { TaxonomyRegistry } from "../lib/contentTaxonomy";
import RichTextEditor from "./RichTextEditor";
import NrcsCloudinaryImageField from "./NrcsCloudinaryImageField";
import NrcsEventLocationFields from "./NrcsEventLocationFields";
import { sortClassificationTerms, type EventClassificationTerm } from "@/lib/eventClassifications";

export type NrcsEventFormValue = ChamberAssignment & {
  id?: string;
  district_key: string;
  title: string | null;
  body_html: string | null;
  notes: string | null;
  location_name: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  start_at: string | null;
  end_at: string | null;
  image_url: string | null;
  status: string;
  classification_term_id: string | null;
  content_taxonomy?: ContentTaxonomy | null;
  location_id?: string | null;
};

type DistrictOption = {
  district_key: string;
  display_name: string;
};

type Props = {
  action: (formData: FormData) => Promise<void>;
  taxonomyRegistry?: TaxonomyRegistry;
  event?: NrcsEventFormValue | null;
  districtOptions: DistrictOption[];
  chamberCatalog: ChamberCatalog | null;
  selectedDistrictKey: string;
  terms: EventClassificationTerm[];
  submitLabel: string;
  canPublish?: boolean;
  canArchive?: boolean;
};

function dateTimeLocalValue(value: string | null | undefined) {
  return value ? value.slice(0, 16) : "";
}

export default function NrcsEventForm({
  action,
  taxonomyRegistry,
  event,
  districtOptions,
  chamberCatalog,
  selectedDistrictKey,
  terms,
  submitLabel,
  canPublish = false,
  canArchive = false,
}: Props) {
  const districtKey = event?.district_key || selectedDistrictKey;
  const sortedTerms = sortClassificationTerms(terms);
  const editorState=event?eventEditorState(event):'draft';

  return (
    <form action={action} className="grid gap-4 rounded border border-neutral-200 bg-white p-6">
      <input type="hidden" name="initial_event_state" value={editorState}/>
      <p className="text-sm text-neutral-600">Drafts may be incomplete. Publishing requires title, start time, location name, address, city, state, and ZIP.</p>
      <div className="grid gap-3 md:grid-cols-2">
        <NrcsEventChamberFields catalog={chamberCatalog} initialDistrict={districtKey}
          districts={districtOptions} assignment={event} />
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Status</span>
          <select name="status" aria-label="Status" defaultValue={editorState} className="rounded border border-neutral-300 px-3 py-2">
            <option value="draft">Draft</option>
            {(canPublish || event?.status === "published") && <option value="published">Published</option>}
            {(canPublish || event?.status === "published") && <option value="cancelled">Cancelled</option>}
            {(canPublish || event?.status === "published") && <option value="postponed">Postponed - No New Date/Time</option>}
            {(canPublish || event?.status === "published") && <option value="rescheduled">Rescheduled</option>}
            {(canArchive || event?.status === "archived") && <option value="archived">Archived</option>}
          </select>
          <span>Cancelled keeps the notice public through its scheduled end time, with a red “CANCELLED: ” title. Postponed keeps the original schedule while details are awaited. For Rescheduled, enter the new schedule. Choose Published to explicitly restore the normal event state.</span>
        </label>
      </div>

      <label className="grid gap-1 text-sm">
        <span className="font-medium">Title</span>
        <input name="title" defaultValue={event?.title || ""} className="rounded border border-neutral-300 px-3 py-2" />
      </label>

      <div className="grid gap-3 md:grid-cols-2">
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Start</span>
          <input name="start_at" type="datetime-local" defaultValue={dateTimeLocalValue(event?.start_at)} className="rounded border border-neutral-300 px-3 py-2" />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">End</span>
          <input name="end_at" type="datetime-local" defaultValue={dateTimeLocalValue(event?.end_at)} className="rounded border border-neutral-300 px-3 py-2" />
        </label>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <NrcsEventLocationFields initial={{
          location_name: event?.location_name || "",
          address: event?.address || "",
          city: event?.city || "",
          state: event?.state || "",
          zip: event?.zip || "",
        }} />
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Classification</span>
          <select
            name="classification_term_id"
            defaultValue={event?.classification_term_id || ""}
            className="rounded border border-neutral-300 px-3 py-2"
          >
            <option value="">None</option>
            {sortedTerms.map((term) => (
              <option key={term.id} value={term.id} disabled={!term.enabled && term.id !== event?.classification_term_id}>
                {term.name} ({term.kind.replace("_", " ")})
                {!term.enabled ? " - disabled" : ""}
              </option>
            ))}
          </select>
        </label>
      </div>

      {taxonomyRegistry && <ContentTaxonomyFields kind="event" value={event?.content_taxonomy} registry={taxonomyRegistry} source={{title:event?.title,district:selectedDistrictKey,legacyName:terms.find(t=>t.id===event?.classification_term_id)?.name,legacyKind:terms.find(t=>t.id===event?.classification_term_id)?.kind}} />}

      <NrcsCloudinaryImageField name="image_url" label="Event Image" initialUrl={event?.image_url} />

      <label className="grid gap-1 text-sm">
        <span className="font-medium">Details</span>
        <RichTextEditor name="body_html" initialHtml={event?.body_html || ""} />
      </label>

      <label className="grid gap-1 text-sm">
        <span className="font-medium">Internal Notes</span>
        <textarea
          name="notes"
          maxLength={10000}
          defaultValue={event?.notes || ""}
          rows={5}
          placeholder="Internal newsroom notes. These are never sent to CMS or displayed publicly."
          className="rounded border border-neutral-300 px-3 py-2"
        />
      </label>

      <div className="flex gap-3">
        <button className="rounded bg-neutral-900 px-4 py-2 text-sm font-semibold text-white">{submitLabel}</button>
        <Link href={`/events?district=${districtKey}`} className="rounded border border-neutral-300 px-4 py-2 text-sm font-semibold">
          Cancel
        </Link>
      </div>
    </form>
  );
}
