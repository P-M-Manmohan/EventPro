# Copyright (c) 2026, Manmohan P M and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import flt, getdate, today


class EventRegistrationEventPro(Document):
    def validate(self):

        self.validate_duplicate_registration()
        self.validate_event_capacity()
        self.validate_registration_period()
        self.validate_discount()

        amount = flt(self.ticket_amount)
        discount = 0

        if self.apply_discount:
            discount = flt(self.discount)

        if discount > amount:
            frappe.throw("Discount cannot be greater than Ticket Amount")

        self.total_amount = amount - discount
        self.update_payment_status()

    def before_insert(self):
        if self.apply_discount:
            self.discount = self.discount or 0
        else:
            self.discount = 0

    def update_payment_status(self):
        precision = max(self.precision("paid_amount") or 2, self.precision("total_amount") or 2)
        paid_amount = flt(self.get("paid_amount"), precision)
        total_amount = flt(self.total_amount, precision)

        if paid_amount < 0:
            frappe.throw("Paid Amount cannot be negative.")

        if paid_amount > total_amount:
            frappe.throw("Paid Amount cannot be greater than Total Amount.")

        if paid_amount == total_amount:
            self.payment_status = "Paid"
        elif paid_amount > 0:
            self.payment_status = "Partially Paid"
        else:
            self.payment_status = "Unpaid"

    def validate_duplicate_registration(self):

        existing = frappe.db.exists(
            "Event Registration-EventPro",
            {
                "event": self.event,
                "participant": self.participant,
                "name": ["!=", self.name]
            }
        )

        if existing:
            frappe.throw(
                "This participant is already registered for this event."
            )

    def validate_event_capacity(self):

        # Draft and pending registrations do not reserve event capacity.
        if self.registration_status != "Approved":
            return

        max_participant = frappe.db.get_value(
            "Event-EventPro",
            self.event,
            "max_participant"
        )


        current_count = frappe.db.count(
            "Event Registration-EventPro",
            {
                "event": self.event,
                "registration_status": "Approved",
                "name": ["!=", self.name]
            }
        )

        if current_count >= max_participant:
            frappe.throw(
                "Registration failed! This event has reached its maximum participant capacity."
            )

    def validate_registration_period(self):

            event = frappe.get_doc("Event-EventPro", self.event)

            current_date = getdate(today())

            start_date = getdate(event.registration_start_date)
            end_date = getdate(event.registration_end_date)

            if current_date < start_date:
                frappe.throw(
                    "Registration has not started yet for this event."
                )

            if current_date > end_date:
                frappe.throw(
                    "Registration period for this event has ended."
                )



    def validate_ticket_price(self):

        event = frappe.get_doc("Event-EventPro", self.event)

        ticket = None

        for row in event.ticket_types:
            if row.ticket_type == self.ticket_type:
                ticket = row
                break

        if not ticket:
            frappe.throw("Invalid Ticket Type for this Event.")

        # Always fetch the price from the Event
        self.ticket_amount = flt(ticket.ticket_price)

    def validate_discount(self):

        discount = flt(self.discount)
        ticket_amount = flt(self.ticket_amount)

        if not self.apply_discount:
            self.discount = 0
            return

        if discount < 0:
            frappe.throw("Discount cannot be negative.")

        if discount > ticket_amount:
            frappe.throw("Discount cannot exceed Ticket Amount.")

    def calculate_total_amount(self):

        discount = flt(self.discount) if self.apply_discount else 0

        self.total_amount = (
            flt(self.ticket_amount) - discount
        )
