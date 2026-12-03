# Copyright (c) 2026, Manmohan P M and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from eventproapp.eventpro.utils import get_event_status


class EventEventPro(Document):
	def validate(self):
		self.validate_registration_dates()
		self.validate_event_dates()
		self.update_event_status()

	def update_event_status(self):
		self.event_status = get_event_status(self)
	def validate_registration_dates(self):

			if self.registration_start_date and self.registration_end_date:

				if self.registration_end_date < self.registration_start_date:
					frappe.throw(
						"Event End Date cannot be earlier than Event Start Date."
					)

	def validate_event_dates(self):

			if self.start_date and self.end_date:

				if self.end_date < self.start_date:
					frappe.throw(

						"Event End Date cannot be earlier than Event Start Date."
						)
