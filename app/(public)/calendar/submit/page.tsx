import { redirect } from "next/navigation";
import ImageUploadField from "@/components/shared/ImageUploadField";
import { getCurrentDistrict } from "@/lib/districtServer";
import { getRequiredEventAddress } from "@/lib/events";
import { sendIntakeToNrcs } from "@/lib/nrcsIntake";

const fieldClassName =
  "min-w-0 w-full max-w-full rounded border border-neutral-300 px-3 py-2 text-sm";

async function sendSubmissionNotificationEmail(submitterEmail: string, districtLabel: string) {
  const resendApiKey = process.env.RESEND_API_KEY;
  if (!resendApiKey) {
    console.warn("[CalendarSubmission] RESEND_API_KEY missing; skipping email notification.");
    return;
  }

  const from = process.env.EVENT_SUBMISSION_EMAIL_FROM || "onboarding@resend.dev";
  const notifyTo = process.env.EVENT_SUBMISSION_NOTIFY_TO || "hello@krtrlocal.tv";
  const to = notifyTo
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to,
      reply_to: submitterEmail,
      subject: `New ${districtLabel} Community Calendar submission`,
      text: `There is a new submission to review for the ${districtLabel} Community Calendar.`,
    }),
  }).catch((error) => {
    console.error("[CalendarSubmission] Resend request failed", error);
    return null;
  });

  if (!response) return;
  if (!response.ok) {
    const detail = await response.text();
    console.error("[CalendarSubmission] Resend rejected email", {
      status: response.status,
      detail,
      from,
      to,
    });
    return;
  }
  console.info("[CalendarSubmission] notification email sent", { to });
}

export default async function SubmitCalendarEventPage() {
  const district = await getCurrentDistrict();
  async function submitEvent(formData: FormData) {
    "use server";

    const submitterName = String(formData.get("submitter_name") || "").trim();
    const submitterPhone = String(formData.get("submitter_phone") || "").trim();
    const submitterEmail = String(formData.get("submitter_email") || "").trim();
    const title = String(formData.get("title") || "").trim();
    const startAt = String(formData.get("start_at") || "");
    const { error: addressError, addressFields } = getRequiredEventAddress(formData);

    if (!title || !startAt) {
      throw new Error("Event title and start time are required.");
    }
    if (addressError || !addressFields) {
      throw new Error(addressError || "Event address is required.");
    }

    const description = String(formData.get("description") || "").trim() || null;
    const endAt = String(formData.get("end_at") || "").trim() || null;
    const imageUrl = String(formData.get("image_url") || "").trim() || null;
    const intakeResult = await sendIntakeToNrcs({
      intake_type: "calendar_submission",
      district_key: district.key,
      title,
      summary: description,
      body: description,
      submitter_name: submitterName,
      submitter_phone: submitterPhone,
      submitter_email: submitterEmail,
      external_source_id: crypto.randomUUID(),
      payload: {
        ...addressFields,
        start_at: startAt,
        end_at: endAt,
        image_url: imageUrl,
      },
    });

    if (!intakeResult.ok) {
      throw new Error(`Unable to send submission to NRCS intake: ${intakeResult.error}`);
    }

    await sendSubmissionNotificationEmail(submitterEmail, district.name);
    redirect("/calendar/submit/thanks");
  }

  return (
    <main className="mx-auto max-w-site px-4 py-6">
      <section className="overflow-hidden rounded-lg bg-white p-4 sm:p-6">
        <header className="mb-4">
          <h1 className="text-2xl font-semibold">Submit an Event</h1>
          <p className="text-sm text-neutral-600">
            Submit your event for review. Submissions are saved as draft until approved.
          </p>
        </header>

        <form action={submitEvent} data-track-submit="event_submission_attempt" className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
          <input
            name="title"
            placeholder="Event title"
            aria-label="Event title"
            required
            className={fieldClassName}
          />
          <input
            name="location_name"
            placeholder="Location name"
            aria-label="Location name"
            required
            className={fieldClassName}
          />
          <input
            name="address"
            placeholder="Address"
            aria-label="Address"
            required
            className={fieldClassName}
          />
          <input
            name="city"
            placeholder="City"
            aria-label="City"
            required
            className={fieldClassName}
          />
          <input
            name="state"
            placeholder="State"
            aria-label="State"
            defaultValue="IA"
            required
            className={fieldClassName}
          />
          <input
            name="zip"
            placeholder="Zip"
            aria-label="Zip"
            required
            className={fieldClassName}
          />
          <label className="grid gap-1 text-sm font-medium text-neutral-700">
            <span>Start date/time</span>
            <input
              name="start_at"
              type="datetime-local"
              required
              className={fieldClassName}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium text-neutral-700">
            <span>End date/time</span>
            <input
              name="end_at"
              type="datetime-local"
              className={fieldClassName}
            />
          </label>
          <textarea
            name="description"
            placeholder="Description"
            aria-label="Description"
            className={`min-h-[100px] ${fieldClassName} md:col-span-2`}
          />
          <div className="min-w-0 rounded border border-neutral-200 bg-neutral-50 p-3 md:col-span-2">
            <h2 className="text-sm font-semibold">Contact Information</h2>
            <p className="mb-3 text-xs text-neutral-600">
              This is used if we need questions answered before publishing.
            </p>
            <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-3">
              <input
                name="submitter_name"
                placeholder="Your name"
                aria-label="Your name"
                required
                className={fieldClassName}
              />
              <input
                name="submitter_phone"
                placeholder="Phone"
                aria-label="Phone"
                required
                className={fieldClassName}
              />
              <input
                name="submitter_email"
                type="email"
                placeholder="Email"
                aria-label="Email"
                required
                className={fieldClassName}
              />
            </div>
          </div>
          <div className="md:col-span-2">
            <ImageUploadField name="image_url" label="Event Image" folder="krtr/events" />
          </div>
          <div className="md:col-span-2">
            <p className="mb-2 text-xs text-neutral-600">
              Your event will be reviewed before it appears on the calendar.
            </p>
            <button
              type="submit"
              className="rounded bg-neutral-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Submit Event
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
