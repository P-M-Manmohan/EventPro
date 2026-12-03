import frappe


def set_eventpro_root():
	request = getattr(frappe.local, "request", None)
	if request and request.path == "/":
		frappe.local.flags.home_page = "index"
