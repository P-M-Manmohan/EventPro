# Copyright (c) 2026, Manmohan P M and contributors
# For license information, please see license.txt

# import frappe
import frappe


def execute(filters=None):
    filters = frappe._dict(filters or {})

    validate_filters(filters)

    columns = get_columns()
    data = get_participant_data(filters)
    chart = get_participant_chart(filters)
    summary = get_summary(filters)

    return columns, data, None, chart, summary


def validate_filters(filters):
    if filters.from_date and filters.to_date:
        if filters.from_date > filters.to_date:
            frappe.throw("From Date cannot be after To Date")


def get_columns():
    return [
        {
            "label": "Participant",
            "fieldname": "participant",
            "fieldtype": "Link",
            "options": "Participant-EventPro",
            "width": 160
        },
        {
            "label": "Participant Name",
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
            "label": "Phone",
            "fieldname": "phone",
            "fieldtype": "Data",
            "width": 120
        },
        {
            "label": "Company",
            "fieldname": "company",
            "fieldtype": "Data",
            "width": 140
        },
        {
            "label": "Event",
            "fieldname": "event",
            "fieldtype": "Data",
            "width": 160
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
            "width": 120
        },
        {
            "label": "Approval Status",
            "fieldname": "approval_status",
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
            "label": "Total Payable",
            "fieldname": "total_payable",
            "fieldtype": "Currency",
            "width": 120
        },
        {
            "label": "Total Paid",
            "fieldname": "total_paid",
            "fieldtype": "Currency",
            "width": 120
        },
        {
            "label": "Balance",
            "fieldname": "balance",
            "fieldtype": "Currency",
            "width": 110
        }
    ]

def get_participant_data(filters):
    conditions = ["p.docstatus < 2"]

    if filters.participant_name:
       conditions.append("p.name = %(participant_name)s")

    if filters.from_date:
        conditions.append("DATE(p.creation) >= %(from_date)s")

    if filters.to_date:
        conditions.append("DATE(p.creation) <= %(to_date)s")

    where_clause = " AND ".join(conditions)

    participants = frappe.db.sql(f"""
        SELECT
            p.name AS participant,
            p.name1 AS participant_name,
            p.email,
            p.phone,
            p.company,
            p.creation
        FROM `tabParticipant-EventPro` p
        WHERE {where_clause}
        ORDER BY p.creation DESC
    """, {
    "participant_name": filters.participant_name,
    "from_date": filters.from_date,
    "to_date": filters.to_date
    }, as_dict=True)

    data = []

    for participant in participants:
        registrations = frappe.db.sql("""
            SELECT
                r.name AS registration,
                e.event_name AS event,
                r.ticket_type,
                r.registration_date,
                r.registration_status AS approval_status,
                r.payment_status,
                r.total_amount AS total_payable,
                r.paid_amount AS total_paid,
                (
                    COALESCE(r.total_amount, 0) -
                    COALESCE(r.paid_amount, 0)
                ) AS balance
            FROM `tabEvent Registration-EventPro` r
            LEFT JOIN `tabEvent-EventPro` e
                ON e.name = r.event
				WHERE
					r.participant = %(participant)s
					AND r.docstatus < 2
            ORDER BY r.registration_date DESC
        """, {
            "participant": participant.participant
        }, as_dict=True)

        if not registrations:
            data.append({
                "participant": participant.participant,
                "participant_name": participant.participant_name,
                "email": participant.email,
                "phone": participant.phone,
                "company": participant.company
            })
            continue

        for index, registration in enumerate(registrations):
            row = registration.copy()

            if index == 0:
                row.update({
                    "participant": participant.participant,
                    "participant_name": participant.participant_name,
                    "email": participant.email,
                    "phone": participant.phone,
                    "company": participant.company
                })

            data.append(row)

    return data

def get_summary(filters):
    conditions = ["p.docstatus < 2"]

    if filters.participant_name:
        conditions.append("p.name = %(participant_name)s")
    if filters.from_date:
        conditions.append("DATE(p.creation) >= %(from_date)s")

    if filters.to_date:
        conditions.append("DATE(p.creation) <= %(to_date)s")

    where_clause = " AND ".join(conditions)

    result = frappe.db.sql(f"""
        SELECT
            COUNT(DISTINCT p.name) AS total_participants,
            COUNT(DISTINCT r.name) AS total_registrations,
            COUNT(DISTINCT r.event) AS total_events,
            SUM(COALESCE(r.total_amount, 0)) AS total_payable,
            SUM(COALESCE(r.paid_amount, 0)) AS total_paid,
            SUM(
                COALESCE(r.total_amount, 0) -
                COALESCE(r.paid_amount, 0)
            ) AS outstanding

        FROM `tabParticipant-EventPro` p

        LEFT JOIN `tabEvent Registration-EventPro` r
            ON r.participant = p.name
            AND r.docstatus < 2

        WHERE {where_clause}
    """, {
       "participant_name": filters.participant_name,
	   "from_date": filters.from_date,
        "to_date": filters.to_date
    }, as_dict=True)[0]

    return [
        {
            "label": "Total Participants",
            "value": result.total_participants,
            "datatype": "Int"
        },
        {
            "label": "Total Registrations",
            "value": result.total_registrations,
            "datatype": "Int"
        },
        {
            "label": "Events Attended",
            "value": result.total_events,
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


def get_participant_chart(filters):
    conditions = ["p.docstatus < 2"]

    if filters.participant_name:
        conditions.append("p.name1 LIKE %(participant_name)s")

    if filters.from_date:
        conditions.append("DATE(p.creation) >= %(from_date)s")

    if filters.to_date:
        conditions.append("DATE(p.creation) <= %(to_date)s")

    where_clause = " AND ".join(conditions)

    data = frappe.db.sql(f"""
        SELECT
            DATE(p.creation) AS date,
            COUNT(p.name) AS participants

        FROM `tabParticipant-EventPro` p

        WHERE {where_clause}

        GROUP BY DATE(p.creation)

        ORDER BY date
    """, {
        "participant_name": f"%{filters.participant_name}%",
        "from_date": filters.from_date,
        "to_date": filters.to_date
    }, as_dict=True)

    return {
        "data": {
            "labels": [str(row.date) for row in data],
            "datasets": [
                {
                    "name": "New Participants",
                    "values": [row.participants for row in data]
                }
            ]
        },
        "type": "line",
        "height": 250
    }
