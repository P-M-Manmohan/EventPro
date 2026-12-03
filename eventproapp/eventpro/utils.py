import frappe
from frappe.utils import getdate, today


def get_event_status(event):
    current_date = getdate(today())

    registration_start = getdate(event.registration_start_date)
    registration_end = getdate(event.registration_end_date)
    event_start = getdate(event.start_date)
    event_end = getdate(event.end_date)

    # Event has already ended
    if current_date > event_end:
        return "Completed"

    # Event is currently happening
    if event_start <= current_date <= event_end:
        return "In-Progress"

    # Registration has not started
    if current_date < registration_start:
        return "Upcoming"

    # Registration is currently open
    if registration_start <= current_date <= registration_end:
        return "Registration Open"

    # Registration has ended, event has not started
    if current_date > registration_end:
        return "Registration Closed"
