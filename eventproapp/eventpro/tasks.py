import frappe
from eventproapp.eventpro.utils import get_event_status


def update_event_statuses():
    events = frappe.get_all(
        "Event-EventPro",
        fields=[
            "name",
            "registration_start_date",
            "registration_end_date",
            "start_date",
            "end_date",
            "event_status"
        ]
    )

    for event in events:
        # Skip events with incomplete date information
        if not all([
            event.registration_start_date,
            event.registration_end_date,
            event.start_date,
            event.end_date
        ]):
            continue

        new_status = get_event_status(event)

        if new_status != event.event_status:
            frappe.db.set_value(
                "Event-EventPro",
                event.name,
                "event_status",
                new_status,
                update_modified=False
            )
