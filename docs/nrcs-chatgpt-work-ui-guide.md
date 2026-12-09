# KRTR NRCS UI Guide for AI Workers

UI reference updated December 8, 2026.

## Sign in and navigate

1. Open the NRCS login page (`/login`).
2. Choose **Continue with Google**, or enter **Email** and **Password** and choose **Sign in with email**.
3. If the authenticator screen appears, select the authenticator, enter its six-digit **Authenticator code**, and choose **Verify authenticator**.
4. Use the left sidebar to open a section. The header displays the signed-in email, role, and active district. Use **Sign out** to end the session.

**Account Security** opens authenticator settings. **Set up authenticator** displays a QR code and a manual setup key; **Verify and enable authenticator** completes enrollment. An existing verified session can add a backup authenticator. The UI does not issue recovery codes and does not allow removal of the last verified authenticator.

Navigation, records, status choices, and editing controls depend on the account's permissions and district access. Role names alone do not describe all available controls. Some features also depend on deployment configuration.

| Sidebar section | Navigation and controls |
| --- | --- |
| Dashboard | Open linked newsroom records and summary sections. |
| Assignment Desk | Filter entries, expand **Submit a pitch**, and use **Add entry**. Assignment editing opens **Update Assignment**; use **Search** and **Save Assignment Change** in that dialog. |
| Radar | Filter entries, expand **Add Radar entry**, or open an entry's linked record. **Create Assignment Desk entry** converts a Radar entry into a desk entry. |
| Stories | Search, filter, open, and create Stories. |
| Homepage & Alerts | Open homepage placement and alert controls. |
| Official Alerts | Open the separate Official Alerts portal, when enabled. |
| Programs | Open Programs, Templates, Editions, and Rundowns. |
| Events | Search, filter, open, create, and duplicate Events. |
| Graphics | Open the Generic, Sports, and Weather generators. |
| Follow-Ups | Open and update Follow-Ups. |
| Global Search | Search across available records and open results; also shows recently opened and recently updated records. |
| Story/Tips Intake | Open incoming Story/tip records. |
| Admin | Expand to see available CMS Deliveries, classification, metadata, taxonomy, sponsorship, user, and media tools. |

## Filters, forms, and save feedback

- Use the page's **District** selector and other filters, then choose **Apply**, **Filter**, or **Search**, according to the displayed button. District selection scopes the list or form; different pages can have their own selector.
- To locate a Story, open **Stories**, enter text in **Search stories**, set lifecycle and district filters, and choose **Apply**. Open a result by its title. **Global Search** provides an alternative entry point.
- Forms have separate save controls. Saving one Story tab or copy stream does not save another. Use the section's named save button.
- Wait for **Saving…** to finish and read the success or error message. Some forms refresh or navigate after saving. Copy saves also update **Current version**.
- If confirmation times out, reload and inspect the saved values or version before retrying. A refreshed page alone does not indicate failure.
- Output editors can prompt before leaving with unsaved changes. Cancel that prompt to return to the form and save.
- NRCS save feedback and CMS delivery feedback describe separate operations. The delivery panel identifies the saved revision and its CMS state.

## Stories

### Create and open

1. Open **Stories** and choose **New Story**.
2. Set **District**, **Lifecycle**, and title in the creation form.
3. Choose **Create Story** to open the new record.

Story lifecycle choices are `idea`, `reporting`, `ready`, `active`, `dormant`, and `closed`. Lifecycle and Web publication status are separate fields.

### Story tabs

| Tab | How to use it |
| --- | --- |
| Overview | Edit district, lifecycle, title, and category; choose **Save Overview**. |
| Facts | Edit internal notes; choose **Save Notes**. Facts are separate from the article body. |
| Copy | Edit the independent Web, Rundown, and Social copy streams. |
| Production | Select an upcoming Edition and attach the current saved Rundown Copy version. This tab appears when available to the account. |
| Workflow | Create/update Follow-Ups and set or change Story wake times. |
| Web Output | Follow **Edit Web & Social Outputs** to the output editor. |
| Tags | Select a tag and choose **Add Tag**; attached tags have **Remove** controls. |
| Review Flags | Read open flags; **Resolve** changes a flag's state. A highlighted tab with `!` and a count indicates open flags. |
| Sources | Add source records and upload private supporting documents. |
| Assets | Attach images, graphics, and videos; open **Create Graphic**. |
| Links | Search for and select related Events and Stories. |

The Story also has a **Content classification** form with its own **Save classification** button, separate from the tab save controls.

### Copy editors and versions

1. Open **Copy**.
2. Locate **Web Copy**, **Rundown Copy**, or **Social Copy**.
3. Edit that stream's Headline and rich-text body.
4. The **Information changed** checkbox records whether the save changes underlying information.
5. Choose **Save New [stream name] Version** and check **Current version**.

Each save creates a new immutable copy version. An existing Rundown item or output can reference an exact earlier version; saving new copy does not automatically replace that reference.

The rich-text toolbar includes Normal text, Heading 1, Heading 2, Bold, Italic, Link, numbered lists, bullet lists, and blockquotes. To insert a link, select its visible text, choose **Link**, and enter the URL. NRCS sanitizes saved HTML.

### Sources, documents, and media

- In **Sources**, fill the source fields and choose **Add Source**. In the document upload form, select an associated source and file, then choose **Upload Document**. The upload control is disabled until a source is associated. Documents appear under **Private Source Documents**.
- In **Assets**, use the Cloudinary picker/uploader for images and graphics. Select or upload through the control and inspect the attached asset preview.
- Use the Mux uploader for a new video or **Mux Library** for an existing accessible video. Processing videos can be listed before they are selectable. Use **Refresh Status** to update processing information; selection requires `ready` status.
- **Create Graphic** opens the generator with the Story attachment context.
- In **Links**, use the Event and related Story search pickers to select records.

## Content classifications

Stories and Events have a structured **Content classification** panel in addition to legacy category/classification fields and Tags.

1. Locate the dimension, such as News category, Event category, Geography, Sport, or Audience.
2. Choose **Add** or **Edit** to open its controls.
3. Use the selector to choose a classification. Large lists also have **Find a classification**.
4. Multi-select dimensions display removable chips. Choose a chip's `×` to remove it. **Clear** resets the dimension; **Unknown** and **Not applicable** appear where supported.
5. Choose **Done** to collapse the dimension controls. This does not save the record.
6. Save with **Save classification** on a Story, or the Event form's save button.

The panel shows context-dependent dimensions as the category or applicability settings change. For School Athletics Events, Sport and Event activity are separate controls; **Show all activity types** expands the activity list.

Expandable sections contain advanced classifications, applicability/school scope overrides, admission/registration/contextual details, and accessibility assessments. Accessibility entries have a state selector and verification notes.

**Use these suggestions** fills missing classification fields in the form. Suggested organization defaults also fill the form; neither control saves it. Unavailable retained terms are marked in the selector. Required-field messages and optional review notes appear below the fields.

## Events

### Create or edit

1. Open **Events**, select list filters, and open an Event or choose **New Event**.
2. Use the form's **District** and **Status** controls.
3. Enter **Title**, **Start**, and **End** using the date/time fields.
4. Enter location information. Type at least two characters in **Location Name** to search. Selecting a result fills its associated location fields; inspect the resulting Location Name, Address, City, State, and ZIP.
5. The legacy **Classification** selector accepts one classification or **None**. Structured **Content classification** has additional independent dimensions.
6. Use the Cloudinary **Event Image** control to upload/select an image and display its preview.
7. Edit **Details** in the rich-text editor and **Internal Notes** in the notes field. Internal Notes remain in NRCS and are not sent to CMS.
8. Submit with the form's create/save button; existing Events use **Save Event**. **Cancel** returns to the Event list.
9. Read the NRCS save result and the separate CMS delivery result.

Drafts can be incomplete. The form identifies title, start time, location name, address, city, state, and ZIP as publication requirements.

### Status and duplication controls

Available status options depend on permissions and the record's existing state:

| Status | UI behavior |
| --- | --- |
| Draft | Stores a draft. |
| Published | Sets or restores the normal published Event state. |
| Cancelled | Keeps a public cancellation notice through the scheduled end time, with a red `CANCELLED: ` title. |
| Postponed - No New Date/Time | Retains the original schedule while displaying the postponed state. |
| Rescheduled | Uses the new schedule entered in Start/End. |
| Archived | Sets the archived state. |

**Duplicate** in the Event list opens an editable new Draft containing copied fields. Change the copied fields and submit to save the new Event. Event repetition uses duplication rather than a recurrence editor.

## Web and Social outputs

Open a Story's **Web Output** tab, then **Edit Web & Social Outputs**.

### Web Output

1. Select **Exact Copy Version**.
2. Set the available **Publication Instruction**: Draft, Scheduled, Published, or Unpublished. The choices and editability depend on permissions and saved output state.
3. Edit Slug, Scheduled At, Published At, Tease, SEO Title, and SEO Description. Date fields display their timezone.
4. Use **Choose Hero Image** and **Use as Hero** to select/attach a hero. This updates the editor; save the Web Output to persist the hero selection. **Clear Hero Image** clears the selection.
5. Select **Article Media** with checkboxes and reorder with the arrow buttons. The hero stays first. Select **Primary Video** separately; unready media is disabled.
6. Choose **Preview Selected Copy** to inspect the selected version and media. Use the image arrows for multiple images; **Close** or Escape dismisses the preview.
7. Choose **Save Web Output**.

### Social Outputs

Select an existing output in **Select social output**, or choose **New Social Output**. Select its copy version, destination, available publication instruction, dates, and media, then choose **Save Social Output**. Switching outputs can display a prompt that unsaved changes will be discarded. **Copy Selected Social Text** copies the selected version's plain text to the clipboard.

### CMS delivery panel

Where shown, the panel displays saved revision, delivery state, errors, and CMS receipt information. **Queue CMS Delivery** sends a saved revision; **Retry CMS Delivery** retries a failed delivery. **Check CMS Status** refreshes a received Web output's confirmation. Delivery controls are disabled while there are unsaved changes or a save is in progress.

Read the full confirmation label: receipt can be non-public, superseded, or have no current public projection. CMS receipt and public visibility are different states.

## Programs, Editions, and Rundowns

### Create a Rundown

1. Open **Programs** and select the district.
2. Locate the Program and choose **Create Rundown from Template**.
3. Enter an Edition Title, or leave it empty for the generated Program/date title.
4. Select the Template and **Live** or **Recorded** mode.
5. Enter the required **Scheduled Air Date/Time** in the displayed timezone and the Recording Date/Time when used.
6. Choose **Create Rundown** to open the copied template items.

Template edits affect future Rundowns; they do not rewrite existing Rundowns. Program and Template editing controls depend on account access.

### Edition settings and items

- Edit Title, Status, Mode, Scheduled Air Date/Time, and Recording Date/Time under **Edition Settings**, then choose **Save Edition**. Status choices include draft, ready, recorded, aired, and archived, subject to available controls.
- Under **Add Story**, choose **Search Stories To Add**, search/select a Story, and select its saved Rundown Copy version. Selection immediately adds that exact version. A Story needs saved Rundown Copy and must match the Edition district to be available.
- The Story's **Production** tab provides another attachment route when visible: select the upcoming Edition and attach the saved Rundown Copy version.
- Under **Add Segment, Script, or Note**, select Type, enter Title and Body, set Segment Kind for segment items, and choose **Add Item**.
- Use **Up** and **Down** to reorder. Edit an item's fields or **Checked in rundown** state and choose **Save Item**.
- Story items retain their pinned copy version. New Story copy versions are separate from the version already attached.
- **Carry To Tomorrow** carries the pinned version. **Carry With New Copy Version** creates a new version for the carried item. **Remove Item**, when visible, removes the item from the Rundown.

### Prompter view

The continuous script is available through **Prompter View** and omits Production Notes. Older Edition links using script mode redirect to the Prompter.

**Prompter View** opens the presentation display in a new tab. Return to the Edition in the original tab to edit the Rundown. Scroll within the text area. Use **Text size** to adjust from 20 to 120 pixels, and **Flip horizontally** or **Flip vertically** to mirror the text. These controls change the display rather than the saved copy.

## Follow-Ups and Story wakes

In a Story's **Workflow** tab, fill **New Follow-Up**, including its required **Due Date** and optional **Due Time** and opening note, and choose **Create Follow-Up**. Existing Follow-Ups have **Update** and a timestamped-note field with **Add Note**. The **Follow-Ups** sidebar provides a separate list entry point.

Under **Story Wake**, use the wake date/time and reason fields with **Set Wake**. Existing wakes have **Snooze Tomorrow**, **3 Days**, **1 Week**, **Custom Snooze**, **Activate**, and **Close** controls. These controls update the stored wake/workflow state.

## Graphics

### Open and save

- Story attachment: open **Assets** and choose **Create Graphic**.
- Edition attachment: use **Create Graphic** under **Edition Graphics** in the Rundown.
- Standalone asset: open **Graphics** in the sidebar. This route has no Story or Edition attachment context.

Switch among **Generic**, **Sports**, and **Weather**. The page displays district and attachment context.

**Download PNG** exports a local file. To store the graphic in NRCS, enter **Asset Title**, Category, and Tags below the generator, then choose the outer **Save to Cloudinary** button. Wait for `Saving to Cloudinary and NRCS...` to finish. A successful save displays confirmation and an image preview; context-linked graphics also appear in the Story or Edition assets. **Retry Save** retries an upload after rendering succeeds but upload fails.

### Generic

1. Select Color Mode: Default, Alert, or Breaking.
2. Enter Kicker/category, Headline, and Body.
3. Toggle reserved photo space and Transparent background as needed for the selected output.
4. Select Canvas size: Vertical 1080 x 1920, Horizontal 1920 x 1080, or KRTR Panel 1080 x 1160.
5. Inspect the preview. The photo guide is preview-only and is not exported.

### Weather

1. For Today, select an icon and enter High, Heading, and Short description.
2. For Tonight, select an icon and enter Low, Heading, and Short description.
3. Select Canvas size, Top title, and transparency.
4. Inspect the preview. Weather icons require network access to load.

### Sports

1. Select **Upcoming** or **Past / Final**, Sport, and Event type.
2. Enter Date, Time, Location, and optional Event name.
3. Select Primary school.
4. For head-to-head events, select Opponent and Home/VS or Away/AT.
5. For multi-school events, use Host school and the opponent/field label.
6. Past / Final exposes score/outcome fields or multi-school result/finish and highlight fields.
7. Select Canvas size and transparency, then inspect the preview before saving.

## Official Alerts and administrative screens

**Official Alerts**, when enabled, opens a separate portal. AI accounts display **AI account · read-only**. Use **Select an alert**, **Load older alerts**, and available history/resource controls to inspect records. Editing and publication forms are absent for read-only accounts.

Expand **Admin** to access the screens visible to the account. **CMS Deliveries** provides delivery inspection. **Master Classifications**, **Metadata Quality**, **Taxonomy**, and **Taxonomy Review** open their respective classification and metadata screens. **Users** opens user records and available permission settings. A missing navigation item or disabled control can reflect account permissions, district scope, record state, or a disabled feature.
