import frappe


def get_context(context):
	context.eventpro_destination = "/eventpro" if frappe.session.user != "Guest" else "/eventpro-login"
