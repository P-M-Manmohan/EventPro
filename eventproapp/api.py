
import frappe
import json

from frappe import _
from frappe.utils import validate_email_address, flt, nowdate
from frappe.model.workflow import apply_workflow




@frappe.whitelist()
def get_employee_portal_role():
    # Ensure the user is logged in
    if frappe.session.user == "Guest":
        frappe.throw(
            "Please log in first.",
            frappe.PermissionError
        )

    if frappe.session.user == "Administrator":
        return "Administrator"

    # Get the logged-in user's roles
    roles = set(frappe.get_roles(frappe.session.user))

    # Check allowed employee roles
    allowed_roles = {
        "Event Manager",
        "Registration Staff"
    }

    employee_roles = roles.intersection(allowed_roles)

    # Reject users without an employee role
    if len(employee_roles) != 1:
        frappe.throw(
            "You are not authorized to access the Employee Portal.",
            frappe.PermissionError
        )

    return employee_roles.pop()


@frappe.whitelist()
def get_eventpro_user_name():
    if frappe.session.user == "Guest":
        frappe.throw("Please log in first.", frappe.PermissionError)

    roles = set(frappe.get_roles(frappe.session.user))
    if frappe.session.user != "Administrator" and not roles.intersection({"Event Manager", "Registration Staff"}):
        frappe.throw("You are not authorized to access the EventPro portal.", frappe.PermissionError)

    return frappe.db.get_value("User", frappe.session.user, "full_name") or frappe.session.user


@frappe.whitelist()
def get_events():
    # Only logged-in Event Managers can retrieve this list
    if frappe.session.user == "Guest":
        frappe.throw("Please log in first.", frappe.PermissionError)

    if "Event Manager" not in frappe.get_roles(frappe.session.user):
        frappe.throw(
            "You are not authorized to view events.",
            frappe.PermissionError
        )

    # get_list respects the user's DocType permissions
    events = frappe.get_list(
        "Event-EventPro",
        fields=[
            "name",
            "event_id",
            "event_name",
            "event_category",
            "start_date",
            "end_date",
            "registration_start_date",
            "registration_end_date",
            "max_participant",
            "event_status"
        ],
        order_by="start_date desc",
        limit_page_length=100
    )

    return events


@frappe.whitelist()
def create_event(
    event_name,
    event_category,
    registration_start_date,
    registration_end_date,
    start_date,
    end_date,
    duration,
    max_participant,
    ticket_types
):

    # Only Event Managers can create events
    if frappe.session.user == "Guest":
        frappe.throw("Please log in first.", frappe.PermissionError)

    if "Event Manager" not in frappe.get_roles(frappe.session.user):
        frappe.throw(
            "Only Event Managers can create events.",
            frappe.PermissionError
        )

    # Check DocType create permission
    if not frappe.has_permission("Event-EventPro", "create"):
        frappe.throw(
            "You do not have permission to create events.",
            frappe.PermissionError
        )
    if isinstance(ticket_types, str):
        ticket_types = json.loads(ticket_types)

    if not ticket_types:
        frappe.throw("Please add at least one ticket type.")

    seen_types = set()

    for ticket in ticket_types:
        ticket_name = ticket.get("ticket_type", "").strip()

        if not ticket_name:
            frappe.throw("Ticket type cannot be empty.")

        if ticket_name.lower() in seen_types:
            frappe.throw(f"Duplicate ticket type: {ticket_name}")

        seen_types.add(ticket_name.lower())

        if ticket.get("ticket_price") in (None, ""):
            frappe.throw(f"Please enter a price for {ticket_name}.")

        if float(ticket["ticket_price"]) < 0:
            frappe.throw(f"Ticket price cannot be negative for {ticket_name}.")


    # Create the Event document
    event = frappe.get_doc({
        "doctype": "Event-EventPro",
        "event_name": event_name,
        "event_category": event_category,
        "registration_start_date": registration_start_date,
        "registration_end_date": registration_end_date,
        "start_date": start_date,
        "end_date": end_date,
        "duration": duration,
        "ticket_types": [
            {
                "ticket_type": ticket["ticket_type"].strip(),
                "ticket_price": ticket["ticket_price"]
            }
        for ticket in ticket_types],
        "max_participant": max_participant
    })

    # Insert triggers Frappe's autoname and validation logic
    event.insert()

    return {
        "name": event.name,
        "event_id": event.event_id,
        "event_name": event.event_name,
        "event_status": event.event_status
    }


@frappe.whitelist()
def get_event_details(event_name):
    # Check login
    if frappe.session.user == "Guest":
        frappe.throw("Please log in first.", frappe.PermissionError)

    # Check role
    if "Event Manager" not in frappe.get_roles(frappe.session.user):
        frappe.throw(
            "Only Event Managers can edit events.",
            frappe.PermissionError
        )

    # Retrieve the event
    event = frappe.get_doc("Event-EventPro", event_name)

    # Check read permission
    if not frappe.has_permission(event, "read"):
        frappe.throw(
            "You are not allowed to view this event.",
            frappe.PermissionError
        )

    return {
        "name": event.name,
        "event_id": event.event_id,
        "event_name": event.event_name,
        "event_category": event.event_category,
        "registration_start_date": event.registration_start_date,
        "registration_end_date": event.registration_end_date,
        "start_date": event.start_date,
        "end_date": event.end_date,
        "duration": event.duration,
        "max_participant": event.max_participant,
        "ticket_types": [
            {
                "ticket_type": ticket.ticket_type,
                "ticket_price": ticket.ticket_price
            }
            for ticket in event.ticket_types
        ]
    }


@frappe.whitelist()
def update_event(event_name, event_name_value, event_category,
                 registration_start_date, registration_end_date,
                 start_date, end_date, duration,
                  max_participant, ticket_types):

    # Check login
    if frappe.session.user == "Guest":
        frappe.throw("Please log in first.", frappe.PermissionError)

    # Check role
    if "Event Manager" not in frappe.get_roles(frappe.session.user):
        frappe.throw(
            "Only Event Managers can update events.",
            frappe.PermissionError
        )

    if isinstance(ticket_types, str):
        ticket_types = json.loads(ticket_types)

    if not ticket_types:
        frappe.throw("Please add at least one ticket type.")

    seen_types = set()

    for ticket in ticket_types:
        ticket_name = ticket.get("ticket_type", "").strip()

        if not ticket_name:
            frappe.throw("Ticket type cannot be empty.")

        if ticket_name.lower() in seen_types:
            frappe.throw(f"Duplicate ticket type: {ticket_name}")

        seen_types.add(ticket_name.lower())

        if ticket.get("ticket_price") in (None, ""):
            frappe.throw(f"Please enter a price for {ticket_name}.")

        if float(ticket["ticket_price"]) < 0:
            frappe.throw(f"Ticket price cannot be negative for {ticket_name}.")


    # Retrieve existing event
    event = frappe.get_doc("Event-EventPro", event_name)

    # Check write permission
    if not frappe.has_permission(event, "write"):
        frappe.throw(
            "You are not allowed to update this event.",
            frappe.PermissionError
        )

    # Update fields
    event.set("ticket_types", [])

    for ticket in ticket_types:
        event.append("ticket_types", {
            "ticket_type": ticket["ticket_type"].strip(),
            "ticket_price": ticket["ticket_price"]
            })
    event.event_name = event_name_value
    event.event_category = event_category
    event.registration_start_date = registration_start_date
    event.registration_end_date = registration_end_date
    event.start_date = start_date
    event.end_date = end_date
    event.duration = 0
    event.max_participant = max_participant

    # Save triggers the controller's validation logic
    event.save()

    return {
        "message": "Event updated successfully",
        "event_id": event.event_id,
        "event_status": event.event_status
    }

@frappe.whitelist()
def delete_event(event_name):

    # Check login
    if frappe.session.user == "Guest":
        frappe.throw(
            "Please log in first.",
            frappe.PermissionError
        )

    # Check role
    if "Event Manager" not in frappe.get_roles(frappe.session.user):
        frappe.throw(
            "Only Event Managers can delete events.",
            frappe.PermissionError
        )

    # Retrieve the event
    event = frappe.get_doc("Event-EventPro", event_name)

    # Check delete permission
    if not frappe.has_permission(event, "delete"):
        frappe.throw(
            "You do not have permission to delete this event.",
            frappe.PermissionError
        )

    # Prevent deletion if registrations exist
    registrations_exist = frappe.db.exists(
        "Event Registration-EventPro",
        {"event": event_name}
    )

    if registrations_exist:
        frappe.throw(
            "This event has registrations and cannot be deleted."
        )

    # Delete the event
    frappe.delete_doc(
        "Event-EventPro",
        event_name
    )

    return {
        "message": "Event deleted successfully"
    }


@frappe.whitelist()
def create_participant(name1, email, phone, company=None):

    # Check login
    if frappe.session.user == "Guest":
        frappe.throw(
            "Please log in first.",
            frappe.PermissionError
        )

    # Check role
    if "Registration Staff" not in frappe.get_roles(frappe.session.user):
        frappe.throw(
            "Only Registration Staff can create participants.",
            frappe.PermissionError
        )

    # Check DocType permission
    if not frappe.has_permission("Participant-EventPro", "create"):
        frappe.throw(
            "You do not have permission to create participants.",
            frappe.PermissionError
        )

    # Create Participant document
    participant = frappe.get_doc({
        "doctype": "Participant-EventPro",
        "name1": name1,
        "email": email,
        "phone": phone,
        "company": company
    })

    # Insert triggers autoname and validation
    participant.insert()

    return {
        "name": participant.name,
        "participant_id": participant.participant_id,
        "name1": participant.name1
    }

@frappe.whitelist()
def get_registration_events():

    if frappe.session.user == "Guest":
        frappe.throw("Please log in first.", frappe.PermissionError)

    if "Registration Staff" not in frappe.get_roles(frappe.session.user):
        frappe.throw(
            "Only Registration Staff can access this feature.",
            frappe.PermissionError
        )

    events = frappe.get_all(
        "Event-EventPro",
        filters={
            "event_status": "Registration Open"
        },
        fields=["name", "event_name"],
        order_by="event_name asc"
    )

    return events

@frappe.whitelist()
def get_event_ticket_types(event_name):

    if frappe.session.user == "Guest":
        frappe.throw("Please log in first.", frappe.PermissionError)

    if "Registration Staff" not in frappe.get_roles(frappe.session.user):
        frappe.throw(
            "Only Registration Staff can access ticket information.",
            frappe.PermissionError
        )

    if not frappe.db.exists("Event-EventPro", event_name):
        frappe.throw("Event does not exist.")

    event = frappe.get_doc("Event-EventPro", event_name)

    if not frappe.has_permission("Event-EventPro", "read", doc=event):
        frappe.throw("You do not have permission to view this event.",
                     frappe.PermissionError)

    return [
        {
            "ticket_type": ticket.ticket_type,
            "ticket_price": ticket.ticket_price
        }
        for ticket in event.ticket_types
    ]

@frappe.whitelist()
def search_participants(search_text, search_field="name1"):

    if frappe.session.user == "Guest":
        frappe.throw("Please log in first.", frappe.PermissionError)

    if "Registration Staff" not in frappe.get_roles(frappe.session.user):
        frappe.throw(
            "Only Registration Staff can search participants.",
            frappe.PermissionError
        )

    if not search_text or len(search_text.strip()) < 2:
        return []

    search_text = f"%{search_text.strip()}%"

    search_field = search_field if search_field in {"name1", "email", "phone"} else "name1"
    participants = frappe.get_list(
        "Participant-EventPro",
        filters=[["Participant-EventPro", search_field, "like", search_text]],
        fields=["name", "participant_id", "name1", "email", "phone"],
        limit_page_length=10,
        order_by="name1 asc"
    )

    return participants


@frappe.whitelist()
def create_registration(
    event,
    ticket_type,
    participant=None,
    name1=None,
    email=None,
    phone=None,
    company=None,
    discount=0,
    apply_discount=False,
    paid_amount=0
):
    print("Received apply_discount:", apply_discount)
    print("Received type:", type(apply_discount))
    # 1. Check login
    if frappe.session.user == "Guest":
        frappe.throw("Please log in first.", frappe.PermissionError)

    # 2. Check role
    if "Registration Staff" not in frappe.get_roles(frappe.session.user):
        frappe.throw(
            "Only Registration Staff can create registrations.",
            frappe.PermissionError
        )

    # 3. Check Registration permissions
    if not frappe.has_permission("Event Registration-EventPro", "create"):
        frappe.throw(
            "You do not have permission to create registrations.",
            frappe.PermissionError
        )

    # 4. Get and validate event
    event_doc = frappe.get_doc("Event-EventPro", event)

    if event_doc.event_status != "Registration Open":
        frappe.throw("Registration is not open for this event.")

    # 5. Find the selected ticket and its price
    selected_ticket = None

    for ticket in event_doc.ticket_types:
        if ticket.ticket_type == ticket_type:
            selected_ticket = ticket
            break

    if not selected_ticket:
        frappe.throw("Invalid ticket type for this event.")

    ticket_price = flt(selected_ticket.ticket_price)

    # 6. Use existing participant or create a new one
    if participant:
        participant_doc = frappe.get_doc("Participant-EventPro", participant)

        if not frappe.has_permission("Participant-EventPro", "read", doc=participant_doc):
            frappe.throw(
                "You do not have permission to access this participant.",
                frappe.PermissionError
            )

    else:
        if not name1 or not email or not phone:
            frappe.throw(
                "Participant name, email and phone are required."
            )

        participant_doc = frappe.get_doc({
            "doctype": "Participant-EventPro",
            "name1": name1,
            "email": email,
            "phone": phone,
            "company": company
        })

        participant_doc.insert()

    # 7. Prevent duplicate registrations
    if frappe.db.exists("Event Registration-EventPro", {
        "event": event,
        "participant": participant_doc.name
    }):
        frappe.throw(
            "This participant is already registered for this event."
        )

    apply_discount = str(apply_discount).lower() in ("true", "1", "yes")

    # 8. Create Registration
    registration = frappe.get_doc({
        "doctype": "Event Registration-EventPro",
        "event": event,
        "participant": participant_doc.name,
        "registration_date": nowdate(),
        "ticket_type": ticket_type,
        "ticket_amount": ticket_price,
        "apply_discount": apply_discount,
        "discount": discount,
        "paid_amount": paid_amount,
        "payment_status": "Unpaid",
        "registration_status": "Draft"
    })
    print(f"Registration: {registration.as_dict()}")

    registration.insert()

    return {
        "registration": registration.name,
        "participant": participant_doc.name,
        "participant_id": participant_doc.participant_id,
    }


@frappe.whitelist()
def get_my_registrations():
    if frappe.session.user == "Guest":
        frappe.throw("Please log in to continue.")

    if "Registration Staff" not in frappe.get_roles():
        frappe.throw("You are not authorized to view registrations.")

    registrations = frappe.get_list(
        "Event Registration-EventPro",
        fields=[
            "name",
            "reg_id",
            "event",
            "participant",
            "registration_date",
            "ticket_type",
            "ticket_amount",
            "total_amount",
            "paid_amount",
            "payment_status",
            "registration_status"
        ],
        order_by="creation desc",
        limit_page_length=100
    )

    for registration in registrations:
        event = frappe.db.get_value(
            "Event-EventPro",
            registration.event,
            ["event_name", "event_id", "event_category"],
            as_dict=True,
        )

        participant = frappe.db.get_value(
            "Participant-EventPro",
            registration.participant,
            "name1"
        )

        registration["event_name"] = event.event_name if event else None
        registration["event_id"] = event.event_id if event else None
        registration["event_category"] = event.event_category if event else None
        registration["participant_name"] = participant

    return registrations


@frappe.whitelist()
def update_registration_paid_amount(registration_name, paid_amount):
    if frappe.session.user == "Guest":
        frappe.throw("Please log in to continue.", frappe.PermissionError)

    if "Registration Staff" not in frappe.get_roles():
        frappe.throw("You are not authorized to update registration payments.", frappe.PermissionError)

    registration = frappe.get_doc("Event Registration-EventPro", registration_name)
    if not frappe.has_permission("Event Registration-EventPro", "write", doc=registration):
        frappe.throw("You do not have permission to update this registration.", frappe.PermissionError)

    precision = max(
        registration.precision("paid_amount") or 2,
        registration.precision("total_amount") or 2,
    )
    paid_amount = flt(paid_amount, precision)
    total_amount = flt(registration.total_amount, precision)
    current_paid_amount = flt(registration.get("paid_amount"), precision)

    if current_paid_amount >= total_amount:
        frappe.throw("This registration is already fully paid.")

    if paid_amount < 0:
        frappe.throw("Paid Amount cannot be negative.")

    if paid_amount > total_amount:
        frappe.throw("Paid Amount cannot be greater than Total Amount.")

    if paid_amount == total_amount:
        payment_status = "Paid"
    elif paid_amount > 0:
        payment_status = "Partially Paid"
    else:
        payment_status = "Unpaid"

    frappe.db.set_value(
        "Event Registration-EventPro",
        registration.name,
        {"paid_amount": paid_amount, "payment_status": payment_status},
        update_modified=True,
    )

    return {"paid_amount": paid_amount, "payment_status": payment_status}

@frappe.whitelist()
def submit_registration_for_approval(registration_name):
    if frappe.session.user == "Guest":
        frappe.throw("Please log in to continue.")

    if "Registration Staff" not in frappe.get_roles():
        frappe.throw("You are not authorized to submit registrations.")

    registration = frappe.get_doc("Event Registration-EventPro", registration_name)

    if not frappe.has_permission("Event Registration-EventPro", "write", doc=registration):
        frappe.throw("You do not have permission to update this registration.")

    if registration.registration_status != "Draft":
        frappe.throw("Only Draft registrations can be submitted for approval.")

    registration.add_comment(
        "Workflow",
        "Registration submitted for approval."
    )

    apply_workflow(registration,"Submit for Approval")

    return {
        "message": "Registration submitted for approval.",
        "registration_status": registration.registration_status
    }

@frappe.whitelist()
def get_pending_registrations():
    if frappe.session.user == "Guest":
        frappe.throw("Please log in to continue.")

    if "Event Manager" not in frappe.get_roles():
        frappe.throw("You are not authorized to manage registrations.")

    registrations = frappe.get_list(
        "Event Registration-EventPro",
        filters={
            "registration_status": "Pending Approval"
        },
        fields=[
            "name",
            "reg_id",
            "event",
            "participant",
            "registration_date",
            "ticket_type",
            "paid_amount",
            "ticket_amount",
            "total_amount",
            "payment_status",
            "registration_status"
        ],
        order_by="creation asc",
        limit_page_length=100
    )

    for registration in registrations:
        event = frappe.db.get_value(
            "Event-EventPro",
            registration.event,
            ["event_name", "event_id", "event_category"],
            as_dict=True,
        )
        registration["event_name"] = event.event_name if event else None
        registration["event_id"] = event.event_id if event else None
        registration["event_category"] = event.event_category if event else None

        registration["participant_name"] = frappe.db.get_value(
            "Participant-EventPro",
            registration.participant,
            "name1"
        )

    return registrations


@frappe.whitelist()
def get_eventpro_report_filter_options():
    if frappe.session.user == "Guest":
        frappe.throw("Please log in to continue.", frappe.PermissionError)
    if "Event Manager" not in frappe.get_roles(frappe.session.user):
        frappe.throw("You are not authorized to access EventPro reports.", frappe.PermissionError)

    staff_role_rows = frappe.get_all(
        "Has Role",
        filters={"role": "Registration Staff", "parenttype": "User"},
        fields=["parent"],
        limit_page_length=0,
    )
    staff_ids = [row.parent for row in staff_role_rows]
    staff = frappe.get_all(
        "User",
        filters={"name": ["in", staff_ids], "enabled": 1},
        fields=["name", "full_name"],
        order_by="full_name asc",
        limit_page_length=0,
    ) if staff_ids else []
    participants = frappe.get_all(
        "Participant-EventPro",
        fields=["name", "participant_id", "name1"],
        order_by="name1 asc",
        limit_page_length=0,
    )
    events = frappe.get_all(
        "Event-EventPro",
        fields=["name", "event_id", "event_name", "event_category"],
        order_by="event_name asc",
        limit_page_length=0,
    )
    return {"staff": staff, "participants": participants, "events": events}


@frappe.whitelist()
@frappe.read_only()
def run_eventpro_script_report(report_name, filters=None):
    if frappe.session.user == "Guest":
        frappe.throw("Please log in to continue.", frappe.PermissionError)
    if "Event Manager" not in frappe.get_roles(frappe.session.user):
        frappe.throw("You are not authorized to run EventPro reports.", frappe.PermissionError)

    allowed_reports = {
        "Staff Report-EventPro",
        "Event Report-EventPro",
        "Participant Report-EventPro",
        "Registration Report-EventPro",
    }
    if report_name not in allowed_reports:
        frappe.throw("This EventPro report is not available in the webview.", frappe.PermissionError)

    report = frappe.get_doc("Report", report_name)
    if report.report_type != "Script Report" or report.is_standard != "Yes":
        frappe.throw("Only the standard EventPro Script Reports can run here.", frappe.PermissionError)
    allowed_roles = {row.role for row in report.roles}
    if not allowed_roles.intersection(frappe.get_roles(frappe.session.user)):
        frappe.throw("You are not authorized to run this report.", frappe.PermissionError)

    if isinstance(filters, str):
        filters = json.loads(filters)
    result = list(report.execute_module(frappe._dict(filters or {})) or [])
    result += [None] * (5 - len(result))
    columns, rows, message, chart, summary = result[:5]
    return {
        "columns": columns or [],
        "result": rows or [],
        "message": message,
        "chart": chart,
        "report_summary": summary or [],
    }


@frappe.whitelist()
def process_registration_approval(registration_name, action):
    if frappe.session.user == "Guest":
        frappe.throw("Please log in to continue.")

    if "Event Manager" not in frappe.get_roles():
        frappe.throw("You are not authorized to approve registrations.")

    if action not in ["Approve", "Reject"]:
        frappe.throw("Invalid workflow action.")

    registration = frappe.get_doc("Event Registration-EventPro", registration_name)

    if not frappe.has_permission("Event Registration-EventPro", "write", doc=registration):
        frappe.throw("You do not have permission to update this registration.")

    if registration.registration_status != "Pending Approval":
        frappe.throw("Only Pending Approval registrations can be processed.")

    apply_workflow(registration, action)

    if action == "Approve" and registration.registration_status == "Approved":
        capacity = frappe.db.get_value(
            "Event-EventPro", registration.event, "max_participant"
        )
        approved_count = frappe.db.count(
            "Event Registration-EventPro",
            {"event": registration.event, "registration_status": "Approved"},
        )

        if capacity and approved_count >= int(capacity):
            remaining = frappe.get_all(
                "Event Registration-EventPro",
                filters={
                    "event": registration.event,
                    "registration_status": ["in", ["Draft", "Pending Approval"]],
                    "name": ["!=", registration.name],
                },
                fields=["name", "registration_status"],
            )

            for row in remaining:
                if row.registration_status == "Pending Approval":
                    pending = frappe.get_doc("Event Registration-EventPro", row.name)
                    apply_workflow(pending, "Reject")
                else:
                    # Draft has no rejection transition in the workflow.
                    frappe.db.set_value(
                        "Event Registration-EventPro",
                        row.name,
                        "registration_status",
                        "Rejected",
                    )

    return {
        "message": f"Registration {action.lower()}d successfully.",
        "registration_status": registration.registration_status
    }


@frappe.whitelist()
def get_registered_participants(event_id):

    if not frappe.db.exists("Event-EventPro", event_id):
        frappe.throw(_("Event not found."))

    event = frappe.get_doc("Event-EventPro", event_id)

    if not frappe.has_permission("Event-EventPro", "read", doc=event):
        frappe.throw(
            _("Not permitted to view this event."),
            frappe.PermissionError
        )

    if not frappe.has_permission("Event Registration-EventPro", "read"):
        frappe.throw(
            _("Not permitted to view registrations."),
            frappe.PermissionError
        )

    participants = frappe.db.sql("""
        SELECT
            r.name,
            r.participant,
            p.name1 AS participant_name,
            r.ticket_type,
            r.registration_date,
            r.payment_status,
            r.registration_status
        FROM `tabEvent Registration-EventPro` r
        LEFT JOIN `tabParticipant-EventPro` p
            ON p.name = r.participant
        WHERE r.event = %s
        ORDER BY r.registration_date ASC
    """, (event_id,), as_dict=True)

    return participants

@frappe.whitelist()
@frappe.validate_and_sanitize_search_inputs
def get_registration_staff(doctype, txt, searchfield, start, page_len, filters):
    return frappe.db.sql("""
        SELECT
            u.name,
            u.full_name
        FROM `tabUser` u
        INNER JOIN `tabHas Role` hr
            ON hr.parent = u.name
        WHERE
            hr.role = 'Registration Staff'
            AND hr.parenttype = 'User'
            AND u.enabled = 1
            AND (
                u.name LIKE %(txt)s
                OR u.full_name LIKE %(txt)s
            )
        GROUP BY u.name
        ORDER BY u.full_name
        LIMIT %(start)s, %(page_len)s
    """, {
        "txt": f"%{txt}%",
        "start": start,
        "page_len": page_len
    })

