# Copyright (c) 2026, Manmohan P M and contributors
# For license information, please see license.txt

# import frappe
import frappe
from frappe import _
from frappe.utils import getdate


def execute(filters=None):
    filters = frappe._dict(filters or {})

    if not filters.get("event"):
        frappe.throw(_("Please select an Event."))

    event = frappe.get_doc("Event-EventPro", filters.event)

    columns = get_columns()
    data = get_registration_data(filters)
    summary = get_event_details(event) + get_summary(filters)
    chart = get_registration_chart(filters)

    return columns, data, None, chart, summary


def get_columns():
    return [
        {
            "label": _("Participant"),
            "fieldname": "participant",
            "fieldtype": "Data",
            "width": 160
        },
        {
            "label": _("Email"),
            "fieldname": "email",
            "fieldtype": "Data",
            "width": 180
        },
        {
            "label": _("Phone"),
            "fieldname": "phone",
            "fieldtype": "Data",
            "width": 120
        },
        {
            "label": _("Company"),
            "fieldname": "company",
            "fieldtype": "Data",
            "width": 140
        },
        {
            "label": _("Ticket Type"),
            "fieldname": "ticket_type",
            "fieldtype": "Data",
            "width": 120
        },
        {
            "label": _("Registration Date"),
            "fieldname": "registration_date",
            "fieldtype": "Datetime",
            "width": 160
        },
        {
            "label": _("Approval Status"),
            "fieldname": "registration_status",
            "fieldtype": "Data",
            "width": 140
        },
        {
            "label": _("Payment Status"),
            "fieldname": "payment_status",
            "fieldtype": "Data",
            "width": 120
        },
        {
            "label": _("Payable Amount"),
            "fieldname": "total_amount",
            "fieldtype": "Currency",
            "width": 130
        },
        {
            "label": _("Paid Amount"),
            "fieldname": "paid_amount",
            "fieldtype": "Currency",
            "width": 120
        },
        {
            "label": _("Balance"),
            "fieldname": "balance",
            "fieldtype": "Currency",
            "width": 120
        }
    ]


def get_registration_data(filters):
    return frappe.db.sql("""
        SELECT
            p.name1 AS participant,
            p.email,
            p.phone,
            p.company,
            reg.ticket_type,
            reg.creation AS registration_date,
            reg.registration_status,
            reg.payment_status,
            reg.total_amount,
            reg.paid_amount,
            (reg.total_amount - reg.paid_amount) AS balance
        FROM `tabEvent Registration-EventPro` reg
        LEFT JOIN `tabParticipant-EventPro` p
            ON p.name = reg.participant
        WHERE
            reg.event = %(event)s
            AND reg.docstatus < 2
        ORDER BY reg.creation DESC
    """, filters, as_dict=True)


def get_summary(filters):
    registrations = frappe.db.sql("""
        SELECT
            COUNT(*) AS total_registrations,
            SUM(CASE
                WHEN registration_status = 'Pending Approval'
                THEN 1 ELSE 0
            END) AS pending_approvals,
            SUM(CASE
                WHEN registration_status = 'Approved'
                THEN 1 ELSE 0
            END) AS approved_registrations,
            SUM(CASE
                WHEN registration_status = 'Approved'
                THEN 1 ELSE 0
            END) AS approved_capacity_used,
            SUM(COALESCE(total_amount, 0)) AS total_payable,
            SUM(COALESCE(paid_amount, 0)) AS total_paid
        FROM `tabEvent Registration-EventPro`
        WHERE
            event = %(event)s
            AND docstatus < 2
    """, filters, as_dict=True)[0]

    event = frappe.get_doc("Event-EventPro", filters.event)

    return [
        {
            "label": _("Total Registrations"),
            "value": registrations.total_registrations,
            "datatype": "Int"
        },
        {
            "label": _("Pending Approvals"),
            "value": registrations.pending_approvals or 0,
            "datatype": "Int"
        },
        {
            "label": _("Approved Registrations"),
            "value": registrations.approved_registrations or 0,
            "datatype": "Int"
        },
        {
            "label": _("Approved Capacity Used"),
            "value": (
                f"{registrations.approved_capacity_used or 0} / "
                f"{event.max_participant}"
            ),
            "datatype": "Data"
        },
        {
            "label": _("Total Payable"),
            "value": registrations.total_payable or 0,
            "datatype": "Currency"
        },
        {
            "label": _("Total Paid"),
            "value": registrations.total_paid or 0,
            "datatype": "Currency"
        },
        {
            "label": _("Outstanding Balance"),
            "value": (
                (registrations.total_payable or 0) -
                (registrations.total_paid or 0)
            ),
            "datatype": "Currency"
        }
    ]


def get_registration_chart(filters):
    event = frappe.get_doc("Event-EventPro", filters.event)

    rows = frappe.db.sql("""
        SELECT
            registration_date,
            COUNT(*) AS total
        FROM `tabEvent Registration-EventPro`
        WHERE
            event = %(event)s
            AND registration_date >= %(start_date)s
            AND registration_date <= %(end_date)s
            AND docstatus < 2
		GROUP BY registration_date
        ORDER BY registration_date
    """, {
        "event": filters.event,
        "start_date": event.registration_start_date,
        "end_date": event.registration_end_date
    }, as_dict=True)

    return {
        "data": {
            "labels": [str(row.registration_date) for row in rows],
            "datasets": [
                {
                    "name": _("New Registrations"),
                    "values": [row.total for row in rows]
                }
            ]
        },
        "type": "line"
    }


def get_event_details(event):
    return [
        {
            "label": _("Event Name"),
            "value": event.event_name,
            "datatype": "Data"
        },
        {
            "label": _("Event Category"),
            "value": event.event_category,
            "datatype": "Data"
        },
        {
            "label": _("Event Dates"),
            "value": f"{event.start_date} to {event.end_date}",
            "datatype": "Data"
        },
        {
            "label": _("Registration Window"),
            "value": (
                f"{event.registration_start_date} to "
                f"{event.registration_end_date}"
            ),
            "datatype": "Data"
        },
        {
            "label": _("Maximum Participants"),
            "value": event.max_participant,
            "datatype": "Int"
        },
        {
            "label": _("Event Status"),
            "value": event.event_status,
            "datatype": "Data"
        }
    ]
