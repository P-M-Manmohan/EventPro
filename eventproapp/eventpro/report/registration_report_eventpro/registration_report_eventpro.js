// Copyright (c) 2026, Manmohan P M and contributors
// For license information, please see license.txt

frappe.query_reports["Registration Report-EventPro"] = {
    filters: [
        {
            fieldname: "event",
            label: "Event",
            fieldtype: "Link",
            options: "Event-EventPro"
        },
        {
            fieldname: "participant",
            label: "Participant",
            fieldtype: "Link",
            options: "Participant-EventPro"
        },
        {
            fieldname: "registration_status",
            label: "Approval Status",
            fieldtype: "Select",
            options: "\nDraft\nPending Approval\nApproved\nRejected"
        },
        {
            fieldname: "payment_status",
            label: "Payment Status",
            fieldtype: "Select",
            options: "\nUnpaid\nPartially Paid\nPaid"
        },
        {
            fieldname: "from_date",
            label: "From Date",
            fieldtype: "Date"
        },
        {
            fieldname: "to_date",
            label: "To Date",
            fieldtype: "Date"
        }
    ]
};
