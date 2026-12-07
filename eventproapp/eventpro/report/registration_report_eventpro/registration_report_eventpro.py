# Copyright (c) 2026, Manmohan P M and contributors
# For license information, please see license.txt

# import frappe
import frappe


def execute(filters=None):
    filters = frappe._dict(filters or {})

    validate_filters(filters)

    columns = get_columns()
    data = get_registration_data(filters)
    chart = get_registration_chart(filters)
    summary = get_summary(filters)

    return columns, data, None, chart, summary


def validate_filters(filters):
    if filters.from_date and filters.to_date:
        if filters.from_date > filters.to_date:
            frappe.throw("From Date cannot be after To Date")


def get_columns():
    return [
        {
            "label": "Registration ID",
            "fieldname": "registration",
            "fieldtype": "Link",
            "options": "Event Registration-EventPro",
            "width": 170
        },
        {
            "label": "Event",
            "fieldname": "event_name",
            "fieldtype": "Data",
            "width": 170
        },
        {
            "label": "Participant",
            "fieldname": "participant_name",
            "fieldtype": "Data",
            "width": 160
        },
        {
            "label": "Email",
            "fieldname": "email",
            "fieldtype": "Data",
            "width": 180
        },
        {
            "label": "Ticket Type",
            "fieldname": "ticket_type",
            "fieldtype": "Data",
            "width": 110
        },
        {
            "label": "Registration Date",
            "fieldname": "registration_date",
            "fieldtype": "Date",
            "width": 130
        },
        {
            "label": "Approval Status",
            "fieldname": "registration_status",
            "fieldtype": "Data",
            "width": 130
        },
        {
            "label": "Payment Status",
            "fieldname": "payment_status",
            "fieldtype": "Data",
            "width": 120
        },
        {
            "label": "Total Amount",
            "fieldname": "total_amount",
            "fieldtype": "Currency",
            "width": 120
        },
        {
            "label": "Paid Amount",
            "fieldname": "paid_amount",
            "fieldtype": "Currency",
            "width": 120
        },
        {
            "label": "Balance",
            "fieldname": "balance",
            "fieldtype": "Currency",
            "width": 120
        }
    ]


def get_conditions(filters):
    conditions = ["r.docstatus < 2"]

    if filters.event:
        conditions.append("r.event = %(event)s")

    if filters.participant:
        conditions.append("r.participant = %(participant)s")

    if filters.registration_status:
        conditions.append(
            "r.registration_status = %(registration_status)s"
        )

    if filters.payment_status:
        conditions.append(
            "r.payment_status = %(payment_status)s"
        )

    if filters.from_date:
        conditions.append(
            "r.registration_date >= %(from_date)s"
        )

    if filters.to_date:
        conditions.append(
            "r.registration_date <= %(to_date)s"
        )

    return " AND ".join(conditions)


def get_query_values(filters):
    return {
        "event": filters.event,
        "participant": filters.participant,
        "registration_status": filters.registration_status,
        "payment_status": filters.payment_status,
        "from_date": filters.from_date,
        "to_date": filters.to_date
    }


def get_registration_data(filters):
    conditions = get_conditions(filters)

    return frappe.db.sql(f"""
        SELECT
            r.name AS registration,
            e.event_name,
            p.name1 AS participant_name,
            p.email,
            r.ticket_type,
            r.registration_date,
            r.registration_status,
            r.payment_status,
            r.total_amount,
            r.paid_amount,

            (
                COALESCE(r.total_amount, 0) -
                COALESCE(r.paid_amount, 0)
            ) AS balance

        FROM `tabEvent Registration-EventPro` r

        LEFT JOIN `tabEvent-EventPro` e
            ON e.name = r.event

        LEFT JOIN `tabParticipant-EventPro` p
            ON p.name = r.participant

        WHERE {conditions}

        ORDER BY r.registration_date DESC, r.creation DESC
    """, get_query_values(filters), as_dict=True)

def get_summary(filters):
    conditions = get_conditions(filters)

    result = frappe.db.sql(f"""
        SELECT
            COUNT(r.name) AS total_registrations,

            SUM(
                CASE
                    WHEN r.registration_status = 'Pending Approval'
                    THEN 1 ELSE 0
                END
            ) AS pending_approvals,

            SUM(
                CASE
                    WHEN r.registration_status = 'Approved'
                    THEN 1 ELSE 0
                END
            ) AS approved_registrations,

            SUM(
                CASE
                    WHEN r.registration_status = 'Rejected'
                    THEN 1 ELSE 0
                END
            ) AS rejected_registrations,

            SUM(COALESCE(r.total_amount, 0)) AS total_payable,
            SUM(COALESCE(r.paid_amount, 0)) AS total_paid,

            SUM(
                COALESCE(r.total_amount, 0) -
                COALESCE(r.paid_amount, 0)
            ) AS outstanding

        FROM `tabEvent Registration-EventPro` r

        WHERE {conditions}
    """, get_query_values(filters), as_dict=True)[0]

    return [
        {
            "label": "Total Registrations",
            "value": result.total_registrations or 0,
            "datatype": "Int"
        },
        {
            "label": "Pending Approvals",
            "value": result.pending_approvals or 0,
            "datatype": "Int"
        },
        {
            "label": "Approved Registrations",
            "value": result.approved_registrations or 0,
            "datatype": "Int"
        },
        {
            "label": "Rejected Registrations",
            "value": result.rejected_registrations or 0,
            "datatype": "Int"
        },
        {
            "label": "Total Payable",
            "value": result.total_payable or 0,
            "datatype": "Currency"
        },
        {
            "label": "Total Paid",
            "value": result.total_paid or 0,
            "datatype": "Currency"
        },
        {
            "label": "Outstanding",
            "value": result.outstanding or 0,
            "datatype": "Currency"
        }
    ]

def get_registration_chart(filters):
    conditions = get_conditions(filters)

    data = frappe.db.sql(f"""
        SELECT
            r.registration_date AS date,
            COUNT(r.name) AS registrations

        FROM `tabEvent Registration-EventPro` r

        WHERE {conditions}

        GROUP BY r.registration_date

        ORDER BY r.registration_date
    """, get_query_values(filters), as_dict=True)

    return {
        "data": {
            "labels": [
                str(row.date) for row in data
            ],
            "datasets": [
                {
                    "name": "Registrations",
                    "values": [
                        row.registrations for row in data
                    ]
                }
            ]
        },
        "type": "line",
        "height": 250
    }
