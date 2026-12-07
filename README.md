# EventPro – User Guide

## 1. About EventPro

EventPro is an event management and registration application designed to make organising events and managing participant registrations easier.

Using EventPro, employees can create and manage events, monitor registrations, manage participant information, review registration requests, and generate registration reports.

Registration Staff create participant registrations in the EventPro workspace. Event Managers configure events, review submitted registrations, and run reports.

## 2. Application Workflow

The main EventPro workflow is:

**Set up employee roles → Create an event → Create a registration draft → Submit for approval → Approve or reject → Track payments → Run reports**
## 3. User Roles and User Creation

EventPro uses role-based access to control which features employees can access. Each employee must be assigned the appropriate role before using the application.

### Available User Roles

| Role | Responsibilities |
|---|---|
| **Administrator** | Has administrative access to the application, including user creation, role assignment, configuration, and overall system management. |
| **Event Manager** | Can create and edit events, review and approve or reject registrations, monitor capacity, and run reports. The Desk shortcut opens Frappe Desk in a new tab. |
| **Registration Staff** | Can search and create participant records, create registration drafts, submit drafts for approval, and record payments. |

### Who Can Create Users?

Only an **Administrator** is authorised to create employee user accounts and assign roles in EventPro.

### Steps to Create an Employee User

1. Log in to ERPNext using a System Manager account.
2. Navigate to **Users**.
3. Click **New** to create a user.
4. Enter the employee's details:
   - First Name
   - Last Name
   - Email Address
   - Mobile Number (if required)
5. Save the user.
6. Open the newly created user record.
7. In the **Roles** section, assign the appropriate EventPro role:
   - Event Manager, or
   - Registration Staff.
8. Save the changes.

## 4. EventPro Workflow, Pages, and Actions

This section follows the application from sign-in through event setup, registration review, payment tracking, and reporting. Pages and navigation options depend on the signed-in user's role.

> **About the screenshots:** These are captures of the running EventPro webview using the sample Event Manager and Registration Staff accounts. Participant names and contact details are masked in the screenshots. Numbered outlines identify controls described in the legends.

### 4.1 Sign in and open the workspace

Open `/eventpro-login`, enter your EventPro username or email and password, then select **Sign in**. **Forgot password?** opens the site's password recovery page. After authentication, EventPro checks the user's role and opens the corresponding dashboard. Users without an allowed role cannot enter the employee workspace.

![EventPro sign-in page with username, password, and sign-in controls highlighted](docs/screenshots/01-login.png)

1. Enter the account email or username.
2. Enter the password.
3. Submit the sign-in form. Use **Forgot password?** if needed.

The portal loads the role and display name with `get_employee_portal_role` and `get_eventpro_user_name`. The sign-in itself uses Frappe's login endpoint. After signing out, the app returns to `/eventpro-login`.

### 4.2 Event Manager flow

#### Dashboard

The Event Manager dashboard summarizes the event program and pending review work. It provides quick links to event creation, the Events page, and approvals. The **Open Desk** shortcut in the top bar opens `/app` in a new tab, leaving EventPro available in the original tab.

![Event Manager dashboard with navigation, event summary, and shortcuts highlighted](docs/screenshots/02-event-manager-dashboard.png)

1. **Open Desk** opens Frappe Desk in a new tab.
2. **Create event** opens the event form.
3. Summary cards show total events, events open for registration, upcoming events, and approvals awaiting review.
4. **Events** opens the event list.
5. **Sign out** ends the EventPro session.
6. **Registration Approvals** opens the pending review list.

The dashboard loads event and pending-registration data with `get_events` and `get_pending_registrations`.

#### Events list

The Events page lists event name and ID, category, event dates, registration dates, capacity, and event status. Search by event name, event ID, or event type. **Create event** opens a blank event form; **Edit** opens the selected event; **Delete** asks for confirmation and is unavailable for events that have registrations.

![Event Manager event list with create, search, and event actions highlighted](docs/screenshots/03-events-list.png)

1. **Create event** starts event setup.
2. Choose the field to search: event name, ID, or type.
3. Enter a search value to filter the list.
4. Use row actions to edit or delete an event. Event rows also show dates, capacity, and current status.

The page uses `get_events`; row actions call `get_event_details`, `update_event`, and `delete_event` as appropriate.

#### Create or edit an event

Enter the event name and category, the event start and end dates, the registration opening and closing dates, and the participant capacity. Add one or more ticket types and their prices. **Add another ticket type** adds a ticket row; each row can be removed. Select **Create event** to save a new event or **Save changes** to update one. **Cancel** returns to Events.

![Event form with event details, dates, capacity, and ticket controls highlighted](docs/screenshots/04-event-form.png)

1. Enter the event name.
2. Choose the category.
3–4. Set the registration opening and closing dates.
5–6. Set the event start and end dates.
7. Set the maximum participant capacity.
8. Add ticket names and prices; remove a row with its × button.
9. Add another ticket type.
10. Cancel or save the event.

Event creation and editing are handled by `create_event` and `update_event`; the edit form first retrieves the record with `get_event_details`. Event status is calculated from the event and registration dates.

| Event status | Date meaning |
|---|---|
| Upcoming | Before registration opens |
| Registration Open | During the registration window |
| Registration Closed | After registration closes and before the event starts |
| In-Progress | During the event dates |
| Completed | After the event ends |

#### Registration approvals

The approvals page contains registrations that are **Pending Approval**. Use its search controls to narrow results by event or participant, and the payment-status filter to review amounts by payment state. The results show the participant, event, ticket, total, paid amount, balance, payment status, and approval status. Select **Approve** or **Reject** on a row to apply the configured workflow action. There is no approval-status filter here because the page already shows pending submissions only.

![Registration approvals with filters and decision actions highlighted](docs/screenshots/05-registration-approvals.png)

1. Search by the selected field and filter by payment status.
2. Review each submission and select **Approve** or **Reject**.

The page loads records using `get_pending_registrations` and sends decisions to `process_registration_approval`. Capacity is consumed by approved registrations. When the event reaches capacity, remaining pending and draft registrations are rejected.

#### Reports

The Reports page runs the standard EventPro Script Reports. Select a report tab, set its filters, then choose **Run report**. Results may include summary cards, charts, and detailed rows. The report page screenshots below show each report's own filters.

![Staff report tab and filters](docs/screenshots/06-report-staff.png)

1. **Staff report** summarizes registration staff activity and registrations over an optional date range; it can be filtered to one staff member.
2. Set the Staff report filters.
3. Select **Run report** to load its output.

![Event report tab and required event filter](docs/screenshots/07-report-event.png)

1. **Event report** requires an event and shows event details, registrations, participant/payment data, and registration trend during the registration period.
2. Select the event to report on.
3. Select **Run report** to load its output.

![Participant report tab and filters](docs/screenshots/08-report-participant.png)

1. **Participant report** can filter by participant and date range. It groups records to one row per participant; **View registrations** expands the participant's event-level details.
2. Set the participant and date filters.
3. Select **Run report** to load its output.

![Registration report tab and filters](docs/screenshots/09-report-registration.png)

1. **Registration report** can filter by event, participant, approval status, payment status, and date range, and shows registration analytics.
2. Set the registration filters.
3. Select **Run report** to load its output.

The page gets filter choices from `get_eventpro_report_filter_options` and runs reports through `run_eventpro_script_report`. More detailed API descriptions are in [API_REFERENCE.md](API_REFERENCE.md).

### 4.3 Registration Staff flow

#### Dashboard

The Registration Staff dashboard summarizes registrations and shows recent records. Select **New registration** to create a record or use the sidebar to open Event Registrations and Participants.

![Registration Staff dashboard with navigation, new-registration shortcut, and records highlighted](docs/screenshots/10-registration-staff-dashboard.png)

1. **New registration** opens the registration form.
2. Summary cards show registration progress.
3. **Event Registrations** opens the registration list.
4. **Participants** opens the participant directory.
5. **Sign out** ends the EventPro session.

The dashboard loads the current staff member's records using `get_my_registrations`.

#### Event Registrations

The registrations page displays summary counts for total registrations, approved, rejected, pending, unpaid, and partially paid. Select one of the status/payment cards to set its matching table filter; select it again to clear that filter. The search controls let you choose event name, event ID, participant name, or event type, then enter a query. Payment and approval status filters can also be set directly.

Rows show registration ID/date, participant, event, ticket, total payable, paid amount, balance, payment state, and approval state. For a draft, **Submit for approval** starts the workflow. Where a balance remains, **Update paid amount** opens an editor to save the amount received.

![Registration list with summary filters, search fields, and row actions highlighted](docs/screenshots/11-registration-list.png)

1. **New registration** opens the registration form.
2–6. Click Approved, Rejected, Pending, Unpaid, or Partially paid to filter the list; click again to clear the card filter.
7. Search using the selected field and set payment/approval filters.
8. Review registration details; submit drafts or update the paid amount when applicable.

The list uses `get_my_registrations`; the row actions use `submit_registration_for_approval` and `update_registration_paid_amount`. Payment status is Unpaid, Partially Paid, or Paid according to the saved paid amount and payable total.

#### New registration

Choose an event that is open for registration, then choose one of that event's ticket types. Search the participant directory by name, email, or phone and select a match, or enter the details for a new participant. Enter the amount received, if any. Select **Apply discount** to reveal the required discount amount field; the discount cannot exceed the ticket price. Select **Create registration** to save the record as a draft.

![New registration form with event, participant, discount, and submit controls highlighted](docs/screenshots/12-registration-form.png)

1. Choose an open event.
2. Choose a ticket type.
3. Search for an existing participant and select the matching result.
4. Alternatively, enter the new participant's details.
5. Select **Apply discount** to show the discount field.
6. Enter the required discount amount when the option is selected.
7. Cancel or create the registration draft.

The form loads eligible events with `get_registration_events`, ticket choices with `get_event_ticket_types`, and existing participant matches with `search_participants`. Submission calls `create_registration`, which validates the event, ticket, participant, and duplicate-registration rules.

#### Participants directory

The Participants page searches the directory by participant name, email, or phone. Search results show participant ID, email, phone, and company. **Add participant** opens a form for a new directory record.

![Participants directory with add and search controls highlighted](docs/screenshots/13-participant-directory.png)

1. **Add participant** opens the participant form.
2. Choose the field to search.
3. Enter at least two characters to show matching participants.

The search uses `search_participants`.

#### Add participant

Enter the participant's full name, email, and phone; company is optional. Select **Save participant** to add the record, or **Cancel** to return to the directory. The participant can then be selected in a new registration.

![Add participant form with required contact fields and save action highlighted](docs/screenshots/14-add-participant.png)

1–4. Enter name, email, phone, and optional company.
5. Cancel or save the participant.

Saving calls `create_participant`.

### 4.4 Additional API helpers

These whitelisted functions support other EventPro workflows and aren't direct actions on the pages above:

- `is_event_employee()` and `get_employee_dashboard()` provide the older Event Employee role check and dashboard data.
- `get_registered_participants(event_id)` returns participant and registration details for an event to callers with the required read permissions.
- `get_registration_staff(doctype, txt, searchfield, start, page_len, filters)` searches enabled Registration Staff users for a link field.

The [API reference](API_REFERENCE.md) lists all whitelisted functions, signatures, and purposes.

### 4.5 Registration status flow

Registration Staff create a record as **Draft**. Selecting **Submit for approval** moves it to **Pending Approval**. An Event Manager then approves or rejects it. Draft and pending registrations do not reserve capacity; approved registrations do. When capacity is reached, the approval handler rejects remaining pending registrations through the workflow and marks remaining drafts Rejected.

Payments are tracked separately from approval. The registration list shows total payable, paid amount, balance, and payment status. Updating the paid amount recalculates payment status without changing the approval status.

## 5. Important Notes

- Ensure event dates and registration dates are correct before saving an event.
- Participants can register only during the applicable registration period.
- Select the correct ticket type during registration.
- Verify participant details before submitting a registration.
- Discounts should not exceed the ticket amount.
- Only authorised employees should approve registrations and manage events.
- Event status is derived from the configured dates when the event is saved.

## 6. Support

For assistance with login issues, event management, registration problems, or other application-related queries, please contact your designated EventPro administrator.

---

**EventPro – Simplifying Event Management and Registration.**
