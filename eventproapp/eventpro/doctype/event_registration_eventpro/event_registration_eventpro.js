// Copyright (c) 2026, Manmohan P M and contributors
// For license information, please see license.txt

frappe.ui.form.on("Event Registration-EventPro", {
    refresh(frm) {
		toggle_discount(frm);
        frm.set_df_property("ticket_type", "options", "");

        if (frm.doc.registration_status === "Approved") {
            frm.page.set_inner_btn_group_as_primary("Print");
        } else {
            frm.remove_custom_button("Print");
        }

		if (
            frm.doc.registration_status === "Approved" &&
            !frm.is_new()
        ) {
            frm.add_custom_button("Print Registration Ticket", function() {

                const url = `/printview?doctype=${encodeURIComponent(frm.doc.doctype)}`
                    + `&name=${encodeURIComponent(frm.doc.name)}`
                    + `&format=${encodeURIComponent("Event Registration Ticket")}`
                    + `&no_letterhead=0`
                    + `&trigger_print=1`;

                window.open(url, "_blank");

            });
        }
	},

	apply_discount: function(frm) {
        toggle_discount(frm);

    },


    before_save(frm) {
        calculate_total(frm);
    }

});


function calculate_total(frm) {

    let amount = flt(frm.doc.ticket_amount);
    let discount = 0;

    if (frm.doc.apply_discount) {
        discount = flt(frm.doc.discount);
    }

    if (discount > amount) {
        frappe.throw("Discount cannot be greater than Ticket Amount");
    }

    frm.set_value("total_amount", amount - discount);
}



function toggle_discount(frm) {

    if (frm.doc.apply_discount) {

        frm.set_df_property("discount", "hidden", 0);
        frm.set_df_property("discount", "reqd", 1);

    } else {

        frm.set_df_property("discount", "hidden", 1);
        frm.set_df_property("discount", "reqd", 0);

        frm.set_value("discount", 0);
    }

    frm.refresh_field("discount");
}
