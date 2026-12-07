// Copyright (c) 2026, Manmohan P M and contributors
// For license information, please see license.txt

frappe.query_reports["Participant Report-EventPro"] = {
		 filters: [
			{
			fieldname: "participant_name",
			label: "Participant",
			fieldtype: "Link",
			options: "Participant-EventPro"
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
