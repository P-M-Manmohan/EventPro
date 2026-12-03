// Copyright (c) 2026, Manmohan P M and contributors
// For license information, please see license.txt

frappe.ui.form.on("Event-EventPro", {

	refresh: function(frm) {

		toggle_discount(frm);

        if (!frm.is_new()) {

            frm.add_custom_button("View Registrations", function() {

                frappe.set_route("List", "Event Registration-EventPro", {
                    event: frm.doc.name
                });

            });
        }
    },

	validate: function(frm) {

        if (frm.doc.registration_start_date&& frm.doc.registration_end_date) {

            if (frm.doc.registration_end_date < frm.doc.registration_start_date) {
                frappe.msgprint({
                    title: "Invalid Date",
                    message: "End Date cannot be earlier than Start Date.",
                    indicator: "orange"
                });

                frappe.validated = false;
            }
        }

        if (frm.doc.start_date && frm.doc.end_date) {

            if (frm.doc.end_date < frm.doc.start_date) {
                frappe.msgprint({
                    title: "Invalid Date",
                    message: "End Date cannot be earlier than Start Date.",
                    indicator: "orange"
                });

                frappe.validated = false;
            }
        }
    },

	before_save: function(frm){
		calculate_duration(frm)
	},


});


function calculate_duration(frm) {

    if (frm.doc.start_date && frm.doc.end_date) {

        let start = frappe.datetime.str_to_obj(frm.doc.start_date);
        let end = frappe.datetime.str_to_obj(frm.doc.end_date);

        let days = frappe.datetime.get_diff(end, start);


		let duration = (days + 1) * 86400;

        frm.set_value('duration', duration);
    }
}

