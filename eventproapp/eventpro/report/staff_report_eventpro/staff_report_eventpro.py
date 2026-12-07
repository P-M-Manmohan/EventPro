# Copyright (c) 2026, Manmohan P M and contributors
# For license information, please see license.txt

# import frappe

import frappe
from frappe import _
from frappe.utils import getdate


def execute(filters=None):
    filters = frappe._dict(filters or {})

    validate_filters(filters)

    columns = get_columns()
    data = get_registration_data(filters)
    chart = get_staff_chart(filters)
    summary = get_summary(filters)

    return columns, data, None, chart, summary


def validate_filters(filters):
    if filters.get("from_date") and filters.get("to_date"):
        if getdate(filters.from_date) > getdate(filters.to_date):
            frappe.throw(_("From Date cannot be later than To Date"))


def get_columns():
    return [
        {
            "label": _("Staff Member"),
            "fieldname": "staff_member",
            "fieldtype": "Data",
            "width": 180
        },
        {
            "label": _("Participant"),
            "fieldname": "participant",
            "fieldtype": "Data",
            "width": 160
        },
        {
            "label": _("Event"),
            "fieldname": "event",
            "fieldtype": "Data",
            "width": 160
        },
        {
            "label": _("Registration Date"),
            "fieldname": "registration_date",
            "fieldtype": "Datetime",
            "width": 170
        },
        {
            "label": _("Registration Status"),
            "fieldname": "registration_status",
            "fieldtype": "Data",
            "width": 150
        }
    ]


def get_registration_data(filters):
    conditions = ["reg.docstatus < 2"]
    values = {}

    if filters.get("staff_member"):
        conditions.append("reg.owner = %(staff_member)s")
        values["staff_member"] = filters.staff_member

    if filters.get("from_date"):
        conditions.append("DATE(reg.creation) >= %(from_date)s")
        values["from_date"] = filters.from_date

    if filters.get("to_date"):
        conditions.append("DATE(reg.creation) <= %(to_date)s")
        values["to_date"] = filters.to_date

    return frappe.db.sql("""
        SELECT
            COALESCE(u.full_name, reg.owner) AS staff_member,
            p.name1 AS participant,
            e.event_name AS event,
            reg.creation AS registration_date,
            reg.registration_status
        FROM `tabEvent Registration-EventPro` reg
        LEFT JOIN `tabUser` u
            ON u.name = reg.owner
        LEFT JOIN `tabParticipant-EventPro` p
            ON p.name = reg.participant
        LEFT JOIN `tabEvent-EventPro` e
            ON e.name = reg.event
        WHERE {conditions}
        ORDER BY reg.creation DESC
    """.format(conditions=" AND ".join(conditions)), values, as_dict=True)


def get_staff_chart(filters):
    conditions = []
    values = {}

    if filters.get("from_date"):
        conditions.append("DATE(creation) >= %(from_date)s")
        values["from_date"] = filters.from_date

    if filters.get("to_date"):
        conditions.append("DATE(creation) <= %(to_date)s")
        values["to_date"] = filters.to_date

    if filters.get("staff_member"):
        conditions.append("owner = %(staff_member)s")
        values["staff_member"] = filters.staff_member

    where_clause = (
        "WHERE " + " AND ".join(conditions)
        if conditions else ""
    )

    registrations = frappe.db.sql("""
        SELECT
            owner,
            COUNT(*) AS total
        FROM `tabEvent Registration-EventPro`
        {where_clause}
        GROUP BY owner
    """.format(where_clause=where_clause), values, as_dict=True)

    participants = frappe.db.sql("""
        SELECT
            owner,
            COUNT(*) AS total
        FROM `tabParticipant-EventPro`
        {where_clause}
        GROUP BY owner
    """.format(where_clause=where_clause), values, as_dict=True)

    staff_counts = {}

    for row in registrations:
        staff_counts[row.owner] = {
            "registrations": row.total,
            "participants": 0
        }

    for row in participants:
        if row.owner not in staff_counts:
            staff_counts[row.owner] = {
                "registrations": 0,
                "participants": row.total
            }
        else:
            staff_counts[row.owner]["participants"] = row.total

    staff_names = list(staff_counts.keys())

    names = frappe.get_all(
        "User",
        filters={"name": ["in", staff_names]},
        fields=["name", "full_name"]
    ) if staff_names else []

    name_map = {row.name: row.full_name for row in names}

    labels = [
        name_map.get(user, user)
        for user in staff_names
    ]

    return {
        "data": {
            "labels": labels,
            "datasets": [
                {
                    "name": _("Registrations Created"),
                    "values": [
                        staff_counts[user]["registrations"]
                        for user in staff_names
                    ]
                },
                {
                    "name": _("Participants Created"),
                    "values": [
                        staff_counts[user]["participants"]
                        for user in staff_names
                    ]
                }
            ]
        },
        "type": "bar",
        "barOptions": {
            "stacked": False
        }
    }


def get_summary(filters):
    conditions_reg = []
    conditions_part = []
    values = {}

    if filters.get("staff_member"):
        conditions_reg.append("owner = %(staff_member)s")
        conditions_part.append("owner = %(staff_member)s")
        values["staff_member"] = filters.staff_member

    if filters.get("from_date"):
        conditions_reg.append("DATE(creation) >= %(from_date)s")
        conditions_part.append("DATE(creation) >= %(from_date)s")
        values["from_date"] = filters.from_date

    if filters.get("to_date"):
        conditions_reg.append("DATE(creation) <= %(to_date)s")
        conditions_part.append("DATE(creation) <= %(to_date)s")
        values["to_date"] = filters.to_date

    where_reg = (
        "WHERE " + " AND ".join(conditions_reg)
        if conditions_reg else ""
    )

    where_part = (
        "WHERE " + " AND ".join(conditions_part)
        if conditions_part else ""
    )

    registration_count = frappe.db.sql("""
        SELECT COUNT(*)
        FROM `tabEvent Registration-EventPro`
        {where_clause}
    """.format(where_clause=where_reg), values)[0][0]

    participant_count = frappe.db.sql("""
        SELECT COUNT(*)
        FROM `tabParticipant-EventPro`
        {where_clause}
    """.format(where_clause=where_part), values)[0][0]

    return [
        {
            "label": _("Registrations Created"),
            "value": registration_count,
            "datatype": "Int",
            "indicator": "Blue"
        },
        {
            "label": _("Participants Created"),
            "value": participant_count,
            "datatype": "Int",
            "indicator": "Green"
        }
    ]


def get_timeline(filters):
    conditions = []
    values = {}

    if filters.get("staff_member"):
        conditions.append("owner = %(staff_member)s")
        values["staff_member"] = filters.staff_member

    if filters.get("from_date"):
        conditions.append("DATE(creation) >= %(from_date)s")
        values["from_date"] = filters.from_date

    if filters.get("to_date"):
        conditions.append("DATE(creation) <= %(to_date)s")
        values["to_date"] = filters.to_date

    where_clause = (
        "WHERE " + " AND ".join(conditions)
        if conditions else ""
    )

    rows = frappe.db.sql("""
        SELECT
            DATE(creation) AS registration_date,
            COUNT(*) AS total
        FROM `tabEvent Registration-EventPro`
        {where_clause}
        GROUP BY DATE(creation)
        ORDER BY registration_date
    """.format(where_clause=where_clause), values, as_dict=True)

    return {
        "data": {
            "labels": [
                str(row.registration_date)
                for row in rows
            ],
            "datasets": [
                {
                    "name": _("Registrations"),
                    "values": [row.total for row in rows]
                }
            ]
        },
        "type": "line"
    }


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
