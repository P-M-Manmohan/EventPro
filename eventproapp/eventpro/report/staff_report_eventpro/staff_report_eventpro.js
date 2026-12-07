// Copyright (c) 2026, Manmohan P M and contributors
// For license information, please see license.txt

frappe.query_reports["Staff Report-EventPro"] = {
	filters: [
		{
			fieldname: "staff_member",
			label: "Staff Member",
			fieldtype: "Link",
			options: "User",
			get_query: function() {
				return {
					query: "eventproapp.api.get_registration_staff"
				};
			}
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
	],
};
