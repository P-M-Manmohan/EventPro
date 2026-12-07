// Copyright (c) 2026, Manmohan P M and contributors
// For license information, please see license.txt

frappe.query_reports["Event Report-EventPro"] = {
    filters: [
        {
            fieldname: "event",
            label: "Event",
            fieldtype: "Link",
            options: "Event-EventPro",
            reqd: 1
        }
    ]
};
