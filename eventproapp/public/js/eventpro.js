(() => {
	const loginRoot = document.getElementById("eventpro-login");
	if (loginRoot) {
		const form = document.getElementById("ep-login-form");
		const errorBox = document.getElementById("ep-login-error");
		const password = document.getElementById("ep-login-password");
		const passwordToggle = loginRoot.querySelector(".ep-password-toggle");
		passwordToggle.addEventListener("click", () => {
			const showPassword = password.type === "password";
			password.type = showPassword ? "text" : "password";
			passwordToggle.textContent = showPassword ? "Hide" : "Show";
			passwordToggle.setAttribute("aria-pressed", String(showPassword));
		});
		if (window.frappe?.session?.user && window.frappe.session.user !== "Guest") {
			window.location.replace("/eventpro");
			return;
		}
		form.addEventListener("submit", (event) => {
			event.preventDefault();
			errorBox.hidden = true;
			const submit = form.querySelector('[type="submit"]');
			submit.disabled = true;
			submit.textContent = "Signing in…";
			const body = new URLSearchParams({
				usr: form.elements.usr.value,
				pwd: form.elements.pwd.value,
			});
			fetch("/api/method/login", {
				method: "POST",
				credentials: "same-origin",
				headers: {
					"Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
					Accept: "application/json",
				},
				body: body.toString(),
			})
				.then(async (response) => {
					let result = {};
					try {
						result = await response.json();
					} catch (_) {
						/* handled as a failed login below */
					}
					if (!response.ok || result.exc || result.exc_type) {
						throw new Error(
							result.message || "Check your username and password and try again.",
						);
					}
					window.location.assign("/eventpro");
				})
				.catch((error) => {
					errorBox.textContent = error.message || "Unable to sign in. Please try again.";
					errorBox.hidden = false;
					submit.disabled = false;
					submit.textContent = "Sign in";
				});
		});
		return;
	}
	const root = document.getElementById("eventpro-app");
	if (!root || !window.frappe) return;

	const API = "eventproapp.api.";
	const state = {
		role: null,
		user: "",
		view: "dashboard",
		events: [],
		registrations: [],
		pending: [],
		eventsSearch: "",
		eventsSearchField: "event_name",
		registrationFilters: { query: "", field: "event_name", payment: "", status: "" },
	scriptReportName: "Staff Report-EventPro",
	scriptReportOptions: null,
	scriptReportFilters: {},
	scriptReportResult: null,
	scriptReportLoading: false,
		editingPaid: "",
		searchTimer: null,
	};
	const $ = (selector, node = root) => node.querySelector(selector);
	const $$ = (selector, node = root) => [...node.querySelectorAll(selector)];
	const esc = (value) =>
		String(value ?? "").replace(
			/[&<>"']/g,
			(char) =>
				({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char],
		);
	const date = (value) => (value ? frappe.datetime.str_to_user(value) : "—");
	const money = (value) => frappe.format(value || 0, { fieldtype: "Currency" });
	const call = (method, args = {}) =>
		new Promise((resolve, reject) =>
			frappe.call({
				method: API + method,
				args,
				callback: (r) => resolve(r.message),
				error: (e) => reject(e),
			}),
		);
	const statusClass = (value) =>
		({
			Approved: "green",
			Paid: "green",
			Completed: "green",
			"Registration Open": "green",
			"Pending Approval": "amber",
			Upcoming: "blue",
			Draft: "gray",
			Unpaid: "amber",
			Rejected: "red",
			"Registration Closed": "gray",
			"In-Progress": "blue",
			"Partially Paid": "amber",
		})[value] || "gray";
	const status = (value) =>
		`<span class="ep-status ${statusClass(value)}">${esc(value || "Unknown")}</span>`;
	const errorText = (error) =>
		error?.message ||
		(error?._server_messages && JSON.parse(error._server_messages)[0]) ||
		"Something went wrong. Please try again.";
	const notifyError = (error) => {
		frappe.msgprint({
			title: "Unable to complete action",
			message: esc(errorText(error)),
			indicator: "red",
		});
	};
	const navItems = [
		{ id: "dashboard", label: "Dashboard", icon: "▦", show: true },
		{ id: "events", label: "Events", icon: "◷", show: () => state.role === "Event Manager" },
		{
			id: "registrations",
			label: "Event Registrations",
			icon: "▤",
			show: () => state.role === "Registration Staff",
		},
		{
			id: "participants",
			label: "Participants",
			icon: "♙",
			show: () => state.role === "Registration Staff",
		},
		{
			id: "approvals",
			label: "Registration Approvals",
			icon: "✓",
			show: () => state.role === "Event Manager",
		},
		{ id: "reports", label: "Reports", icon: "▥", show: () => state.role === "Event Manager" },
	];

	function renderNav() {
		$("#ep-navigation").innerHTML = navItems
			.filter((item) => (typeof item.show === "function" ? item.show() : item.show))
			.map(
				(item) =>
					`<button class="ep-nav-item ${state.view === item.id ? "active" : ""}" data-view="${item.id}"><span class="ep-nav-icon">${item.icon}</span>${item.label}</button>`,
			)
			.join("");
		$("#ep-current-section").textContent = (
			navItems.find((item) => item.id === state.view) || navItems[0]
		).label;
	}
	function heading(title, description, action = "") {
		return `<div class="ep-page-head"><div><div class="ep-eyebrow">EVENTPRO WORKSPACE</div><h1>${title}</h1><p>${description}</p></div>${action ? `<div class="ep-actions">${action}</div>` : ""}</div>`;
	}
	function stat(label, value, icon, meta = "Workspace overview") {
		return `<article class="ep-stat"><span class="ep-stat-icon">${icon}</span><div class="ep-stat-label">${label}</div><div class="ep-stat-value">${value}</div><div class="ep-stat-meta">${meta}</div></article>`;
	}
	function empty(title, detail, icon = "◌") {
		return `<div class="ep-empty"><div class="ep-empty-icon">${icon}</div><b>${title}</b>${detail}</div>`;
	}
	function eventTable(rows, actions = true, emptyText = "No events yet") {
		if (!rows.length)
			return empty(emptyText, emptyText === "No events yet" ? "Create an event to start building your program." : "Try a different event ID, name, or type.", "◷");
		return `<div class="ep-table-wrap"><table class="ep-table"><thead><tr><th>Event</th><th>Category</th><th>Dates</th><th>Registration Dates</th><th>Capacity</th><th>Status</th>${actions ? "<th></th>" : ""}</tr></thead><tbody>${rows.map((e) => `<tr><td><b>${esc(e.event_name)}</b><div class="ep-row-id">${esc(e.event_id || e.name)}</div></td><td>${esc(e.event_category || "—")}</td><td>${date(e.start_date)}${e.end_date && e.end_date !== e.start_date ? ` – ${date(e.end_date)}` : ""}</td><td>${e.registration_start_date ? date(e.registration_start_date) : "—"}${e.registration_end_date ? ` – ${date(e.registration_end_date)}` : ""}</td><td>${esc(e.max_participant || "—")}</td><td>${status(e.event_status)}</td>${actions ? `<td><div class="ep-actions"><button class="ep-button small" data-edit-event="${esc(e.name)}">Edit</button><button class="ep-button small danger" data-delete-event="${esc(e.name)}">Delete</button></div></td>` : ""}</tr>`).join("")}</tbody></table></div>`;
	}
	function registrationTable(rows, options = {}) {
		if (!rows.length)
			return empty(
				options.filtered ? "No matching registrations" : options.pending ? "Nothing to approve" : "No registrations found",
				options.filtered
					? "Try changing the search text or filters."
					: options.pending
					? "New submissions will appear here."
					: "Create a registration to see it here.",
				"▤",
			);
		const tableRows = rows
			.map((r) => {
				const paid = Number(r.paid_amount || 0);
				const total = Number(r.total_amount ?? r.ticket_amount ?? 0);
				const balance = Math.max(total - paid, 0);
				const canEditPaid = !options.pending && paid < total;
				const editorOpen = state.editingPaid === r.name;
				const actions = options.pending
					? `<div class="ep-actions"><button class="ep-button small primary" data-approve="${esc(r.name)}">Approve</button><button class="ep-button small danger" data-reject="${esc(r.name)}">Reject</button></div>`
					: `<div class="ep-actions">${r.registration_status === "Draft" ? `<button class="ep-button small" data-submit="${esc(r.name)}">Submit for approval</button>` : ""}${canEditPaid ? `<button class="ep-button small" data-edit-paid="${esc(r.name)}">${editorOpen ? "Editing payment" : "Update paid amount"}</button>` : ""}</div>`;
				const row = `<tr><td><b>${esc(r.reg_id || r.name)}</b><div class="ep-row-id">${date(r.registraton_date || r.registration_date)}</div></td><td>${esc(r.participant_name || r.participant || "—")}</td><td>${esc(r.event_name || r.event || "—")}</td><td>${esc(r.ticket_type || "—")}</td><td>${money(total)}</td><td><b>${money(paid)}</b></td><td>${money(balance)}</td><td>${status(r.payment_status)}</td><td>${status(r.registration_status)}</td><td>${actions}</td></tr>`;
				const editor = editorOpen
					? `<tr class="ep-paid-editor-row"><td colspan="${options.pending ? 9 : 10}"><div class="ep-paid-editor"><label for="ep-paid-${esc(r.name)}">Amount paid</label><input id="ep-paid-${esc(r.name)}" type="number" min="0" max="${total}" step="any" value="${paid}"><button type="button" class="ep-button small" data-max-paid="${esc(r.name)}">Use maximum</button><button type="button" class="ep-button small primary" data-save-paid="${esc(r.name)}">Save amount</button><button type="button" class="ep-button small" data-cancel-paid="${esc(r.name)}">Cancel</button><span class="ep-paid-hint">Maximum ${money(total)}</span></div></td></tr>`
					: "";
				return row + editor;
			})
			.join("");
		return `<div class="ep-table-wrap"><table class="ep-table"><thead><tr><th>Registration</th><th>Participant</th><th>Event</th><th>Ticket</th><th>Total</th><th>Paid</th><th>Balance</th><th>Payment</th><th>Status</th><th></th></tr></thead><tbody>${tableRows}</tbody></table></div>`;
	}
	function filterRegistrationRows(rows) {
		const filters = state.registrationFilters;
		const query = filters.query.trim().toLocaleLowerCase();
		const searchFields = {
			event_name: "event_name",
			event_id: "event_id",
			participant_name: "participant_name",
			event_category: "event_category",
		};
		return rows.filter((row) => {
			const value = row[searchFields[filters.field]];
			const matchesText = !query || String(value || "").toLocaleLowerCase().includes(query);
			return matchesText && (!filters.payment || row.payment_status === filters.payment) &&
				(!filters.status || row.registration_status === filters.status);
		});
	}
	function registrationFiltersMarkup(options = {}) {
		const filters = state.registrationFilters;
		const selected = (value, current) => value === current ? " selected" : "";
		return `<div class="ep-registration-filters ${options.pending ? "pending" : ""}"><div class="ep-field"><label for="ep-registration-field">Search by</label><select id="ep-registration-field"><option value="event_name"${selected("event_name", filters.field)}>Event name</option><option value="event_id"${selected("event_id", filters.field)}>Event ID</option><option value="participant_name"${selected("participant_name", filters.field)}>Participant name</option><option value="event_category"${selected("event_category", filters.field)}>Event type</option></select></div><div class="ep-field"><label for="ep-registration-search">Search text</label><input id="ep-registration-search" type="search" value="${esc(filters.query)}" placeholder="Enter ${filters.field === "event_id" ? "event ID" : filters.field === "participant_name" ? "participant name" : filters.field === "event_category" ? "event type" : "event name"}"></div><div class="ep-field"><label for="ep-registration-payment-filter">Payment status</label><select id="ep-registration-payment-filter"><option value="">All payment statuses</option><option${selected("Unpaid", filters.payment)}>Unpaid</option><option${selected("Partially Paid", filters.payment)}>Partially Paid</option><option${selected("Paid", filters.payment)}>Paid</option></select></div>${options.pending ? "" : `<div class="ep-field"><label for="ep-registration-status-filter">Approval status</label><select id="ep-registration-status-filter"><option value="">All approval statuses</option><option${selected("Draft", filters.status)}>Draft</option><option${selected("Pending Approval", filters.status)}>Pending Approval</option><option${selected("Approved", filters.status)}>Approved</option><option${selected("Rejected", filters.status)}>Rejected</option></select></div>`}</div>`;
	}
	function registrationResults(rows, options = {}) {
		const filtered = filterRegistrationRows(rows);
		const filters = state.registrationFilters;
		const hasFilters = !!(filters.query.trim() || filters.payment || filters.status);
		return registrationTable(filtered, { ...options, filtered: hasFilters });
	}
	function refreshRegistrationResults() {
		const results = $("#ep-registration-results");
		if (!results) return;
		const pending = state.view === "approvals";
		results.innerHTML = registrationResults(
			pending ? state.pending : state.registrations,
			pending ? { pending: true } : {},
		);
	}
	function syncRegistrationFilterCards() {
		root.querySelectorAll("[data-registration-filter]").forEach((card) => {
			const active = state.registrationFilters[card.dataset.registrationFilter] === card.dataset.filterValue;
			card.classList.toggle("active", active);
			card.setAttribute("aria-pressed", String(active));
		});
	}
	function renderDashboard() {
		const name = state.user.split(" ")[0] || "there";
		if (state.role === "Administrator") {
			return `${heading(`Welcome, ${esc(name)}`, "Your EventPro administrator session is ready.")}
        <section class="ep-card"><div class="ep-card-head"><div><h2>Administrator access</h2><p>Open the Frappe Desk to manage site setup and administrative tools.</p></div><a class="ep-button primary" href="/app">Open Desk ↗</a></div></section>`;
		}
		if (state.role === "Event Manager") {
			return `${heading(`Welcome back, ${esc(name)}`, "Here’s what is happening across your events today.", '<button class="ep-button primary" data-view="event-form">＋ Create event</button>')}
        <div class="ep-grid">${stat("Total events", state.events.length, "◷", "Across your program")}${stat("Registration open", state.events.filter((e) => e.event_status === "Registration Open").length, "↗", "Accepting participants")}${stat("Upcoming", state.events.filter((e) => e.event_status === "Upcoming").length, "⌁", "Scheduled events")}${stat("Needs approval", state.pending.length, "✓", "Awaiting your review")}</div>
        <section class="ep-card"><div class="ep-card-head"><div><h2>Events</h2><p>Manage your event schedule and registration windows.</p></div><button class="ep-button" data-view="events">View all events →</button></div>${eventTable(state.events.slice(0, 6), true)}</section>
        <section class="ep-card"><div class="ep-card-head"><div><h2>Pending approvals</h2><p>Review registration requests from your team.</p></div><button class="ep-button" data-view="approvals">Open approvals →</button></div>${registrationTable(state.pending.slice(0, 5), { pending: true })}</section>`;
		}
		return `${heading(`Welcome back, ${esc(name)}`, "Your registration workspace is ready.", '<button class="ep-button primary" data-view="registration-form">＋ New registration</button>')}
      <div class="ep-grid">${stat("Registrations", state.registrations.length, "▤", "Your recent records")}${stat("Drafts", state.registrations.filter((r) => r.registration_status === "Draft").length, "◷", "Ready to submit")}${stat("Pending approval", state.registrations.filter((r) => r.registration_status === "Pending Approval").length, "✓", "Submitted for review")}${stat("Approved", state.registrations.filter((r) => r.registration_status === "Approved").length, "✦", "Confirmed registrations")}</div>
      <section class="ep-card"><div class="ep-card-head"><div><h2>Recent registrations</h2><p>Track participant sign-ups and approval status.</p></div><button class="ep-button" data-view="registrations">View all →</button></div>${registrationTable(state.registrations.slice(0, 8))}</section>`;
	}
	function filteredEvents() {
		const query = state.eventsSearch.trim().toLocaleLowerCase();
		const field = { event_id: "event_id", event_name: "event_name", event_category: "event_category" }[state.eventsSearchField];
		return state.events.filter((event) =>
			!query || String((state.eventsSearchField === "event_id" ? event.event_id || event.name : event[field]) || "").toLocaleLowerCase().includes(query),
		);
	}
	function renderEvents() {
		const rows = filteredEvents();
		const query = state.eventsSearch.trim();
		const selected = (value) => value === state.eventsSearchField ? " selected" : "";
		return `${heading("Events", "Create and manage the events in your program.", '<button class="ep-button primary" data-view="event-form">＋ Create event</button>')}<section class="ep-card"><div class="ep-card-head"><div><h2>All events</h2><p>${state.events.length} event${state.events.length === 1 ? "" : "s"} in your workspace</p></div></div><div class="ep-event-search"><div class="ep-field"><label for="ep-events-field">Search by</label><select id="ep-events-field"><option value="event_name"${selected("event_name")}>Event name</option><option value="event_id"${selected("event_id")}>Event ID</option><option value="event_category"${selected("event_category")}>Event type</option></select></div><div class="ep-field"><label for="ep-events-search">Search text</label><input id="ep-events-search" type="search" value="${esc(state.eventsSearch)}" placeholder="Enter ${state.eventsSearchField === "event_id" ? "event ID" : state.eventsSearchField === "event_category" ? "event type" : "event name"}"></div></div><div id="ep-events-table" class="ep-event-table">${eventTable(rows, true, query ? "No matching events" : "No events yet")}</div></section>`;
	}
	function renderRegistrations() {
		const registrations = state.registrations;
		const metrics = [
			["Total registrations", registrations.length],
			["Approved", registrations.filter((row) => row.registration_status === "Approved").length, "status", "Approved"],
			["Rejected", registrations.filter((row) => row.registration_status === "Rejected").length, "status", "Rejected"],
			["Pending", registrations.filter((row) => row.registration_status === "Pending Approval").length, "status", "Pending Approval"],
			["Unpaid", registrations.filter((row) => row.payment_status === "Unpaid").length, "payment", "Unpaid"],
			["Partially paid", registrations.filter((row) => row.payment_status === "Partially Paid").length, "payment", "Partially Paid"],
		];
		const cards = metrics.map(([label, value, filter, filterValue]) => {
			const card = stat(label, value, "▦", "");
			if (!filter) return card;
			const active = state.registrationFilters[filter] === filterValue;
			return card
				.replace('<article class="ep-stat">', `<button type="button" class="ep-stat ep-stat-filter${active ? " active" : ""}" data-registration-filter="${filter}" data-filter-value="${esc(filterValue)}" aria-pressed="${active}">`)
				.replace("</article>", "</button>");
		}).join("");
		return `${heading("Event registrations", "Create participant registrations and track their progress.", '<button class="ep-button primary" data-view="registration-form">＋ New registration</button>')}<div class="ep-grid ep-registration-summary">${cards}</div><section class="ep-card"><div class="ep-card-head"><div><h2>All registrations</h2><p>Draft, submitted, and approved records.</p></div></div>${registrationFiltersMarkup()}<div id="ep-registration-results">${registrationResults(registrations)}</div></section>`;
	}
	function renderApprovals() {
		return `${heading("Registration approvals", "Review submissions and record an approval decision.")}<section class="ep-card"><div class="ep-card-head"><div><h2>Waiting for review</h2><p>${state.pending.length} submission${state.pending.length === 1 ? "" : "s"} pending</p></div></div>${registrationFiltersMarkup({ pending: true })}<div id="ep-registration-results">${registrationResults(state.pending, { pending: true })}</div></section>`;
	}
	const scriptReportDefs = [
		["Staff Report-EventPro", "Staff report"],
		["Event Report-EventPro", "Event report"],
		["Participant Report-EventPro", "Participant report"],
		["Registration Report-EventPro", "Registration report"],
	];
	function reportSelect(label, name, entries, selectedValue = "", required = false) {
		return `<div class="ep-field"><label for="report-filter-${name}">${esc(label)}${required ? " *" : ""}</label><select id="report-filter-${name}" name="${name}" data-report-filter ${required ? "required" : ""}>${entries.map(([value, text]) => `<option value="${esc(value)}"${value === selectedValue ? " selected" : ""}>${esc(text)}</option>`).join("")}</select></div>`;
	}
	function reportDateInput(label, name) {
		return `<div class="ep-field"><label for="report-filter-${name}">${esc(label)}</label><input id="report-filter-${name}" name="${name}" data-report-filter type="date" value="${esc(state.scriptReportFilters[name] || "")}"></div>`;
	}
	function reportCurrency(value) {
		const formatted = frappe.format(value || 0, { fieldtype: "Currency" }, { only_value: true });
		const container = document.createElement("div");
		container.innerHTML = formatted;
		return container.textContent.replace(/\bINR\b\s*/g, "₹ ").trim();
	}
	function renderScriptReportFilters() {
		const options = state.scriptReportOptions || { staff: [], participants: [], events: [] };
		const eventChoices = [["", "Select an event"], ...options.events.map((event) => [event.name, `${event.event_name} (${event.event_id || event.name})`])];
		const participantChoices = [["", "All participants"], ...options.participants.map((person) => [person.name, `${person.name1} (${person.participant_id || person.name})`])];
		if (state.scriptReportName === "Staff Report-EventPro") {
			const staffChoices = [["", "All registration staff"], ...options.staff.map((person) => [person.name, person.full_name || person.name])];
			return `${reportSelect("Staff member", "staff_member", staffChoices, state.scriptReportFilters.staff_member || "")}${reportDateInput("From date", "from_date")}${reportDateInput("To date", "to_date")}`;
		}
		if (state.scriptReportName === "Event Report-EventPro") {
			return reportSelect("Event", "event", eventChoices, state.scriptReportFilters.event || "", true);
		}
		if (state.scriptReportName === "Participant Report-EventPro") {
			return `${reportSelect("Participant", "participant_name", participantChoices, state.scriptReportFilters.participant_name || "")}${reportDateInput("From date", "from_date")}${reportDateInput("To date", "to_date")}`;
		}
		return `${reportSelect("Event", "event", [["", "All events"], ...eventChoices.slice(1)], state.scriptReportFilters.event || "")}${reportSelect("Participant", "participant", participantChoices, state.scriptReportFilters.participant || "")}${reportSelect("Approval status", "registration_status", [["", "All statuses"], ["Draft", "Draft"], ["Pending Approval", "Pending Approval"], ["Approved", "Approved"], ["Rejected", "Rejected"]], state.scriptReportFilters.registration_status || "")}${reportSelect("Payment status", "payment_status", [["", "All statuses"], ["Unpaid", "Unpaid"], ["Partially Paid", "Partially Paid"], ["Paid", "Paid"]], state.scriptReportFilters.payment_status || "")}${reportDateInput("From date", "from_date")}${reportDateInput("To date", "to_date")}`;
	}
	function renderScriptReportSummary(summary) {
		if (!summary?.length) return "";
		return `<div class="ep-grid ep-script-report-summary">${summary.map((item) => {
			const value = item.datatype === "Currency"
				? reportCurrency(item.value)
				: item.value;
			return `<article class="ep-stat"><div class="ep-stat-label">${esc(item.label)}</div><div class="ep-stat-value">${esc(value ?? "—")}</div></article>`;
		}).join("")}</div>`;
	}
	function renderScriptReportChart(chart) {
		const labels = chart?.data?.labels || [];
		const datasets = chart?.data?.datasets || [];
		if (!labels.length || !datasets.length) return "";
		const width = 800, height = 300, left = 48, right = 22, top = 24, bottom = 52;
		const plotWidth = width - left - right, plotHeight = height - top - bottom;
		const colors = ["#3158d5", "#13a58a", "#e7a52c", "#d65362", "#8b66c2"];
		const maximum = Math.max(1, ...datasets.flatMap((set) => (set.values || []).map((value) => Number(value) || 0)));
		const line = chart.type === "line";
		const axes = [0, Math.ceil(maximum / 2), maximum].filter((value, index, all) => all.indexOf(value) === index).map((value) => {
			const y = top + plotHeight - (value / maximum) * plotHeight;
			return `<line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" class="ep-report-axis"/><text x="${left - 9}" y="${y + 4}" text-anchor="end">${value}</text>`;
		}).join("");
		const shapes = line
			? datasets.map((set, setIndex) => {
				const values = set.values || [];
				const points = values.map((value, index) => {
					const x = labels.length === 1 ? left + plotWidth / 2 : left + index * plotWidth / (labels.length - 1);
					const y = top + plotHeight - ((Number(value) || 0) / maximum) * plotHeight;
					return `${x},${y}`;
				}).join(" ");
				return `<polyline points="${points}" fill="none" stroke="${colors[setIndex % colors.length]}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
			}).join("")
			: datasets.map((set, setIndex) => (set.values || []).map((value, index) => {
				const groupWidth = plotWidth / labels.length;
				const barWidth = Math.max(2, groupWidth * 0.72 / datasets.length);
				const x = left + index * groupWidth + groupWidth * 0.14 + setIndex * barWidth;
				const barHeight = ((Number(value) || 0) / maximum) * plotHeight;
				return `<rect x="${x}" y="${top + plotHeight - barHeight}" width="${barWidth - 2}" height="${barHeight}" rx="3" fill="${colors[setIndex % colors.length]}"><title>${esc(set.name)} · ${esc(labels[index])}: ${Number(value) || 0}</title></rect>`;
			}).join("")).join("");
		const labelStep = Math.max(1, Math.ceil(labels.length / 7));
		const xLabels = labels.map((label, index) => index % labelStep === 0 || index === labels.length - 1 ? `<text x="${left + (labels.length === 1 ? plotWidth / 2 : index * plotWidth / (labels.length - 1))}" y="${height - 15}" text-anchor="middle">${esc(String(label).slice(0, 14))}</text>` : "").join("");
		const legend = datasets.map((set, index) => `<span><i style="background:${colors[index % colors.length]}"></i>${esc(set.name)}</span>`).join("");
		return `<section class="ep-card ep-script-chart-card"><div class="ep-card-head"><div><h2>${esc(state.scriptReportName.replace("-EventPro", ""))} chart</h2></div></div><svg class="ep-script-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(state.scriptReportName)} chart">${axes}${shapes}${xLabels}</svg><div class="ep-script-chart-legend">${legend}</div></section>`;
	}
	function renderScriptReportTable(result) {
		const columns = result?.columns || [];
		const rows = result?.result || [];
		if (!rows.length) return empty("No report rows", result?.message ? esc(result.message) : "Change the filters or try another report period.", "▤");
		if (state.scriptReportName === "Participant Report-EventPro") {
			return renderParticipantScriptReportTable(rows);
		}
		return `<section class="ep-card"><div class="ep-card-head"><div><h2>Report details</h2><p>${rows.length} row${rows.length === 1 ? "" : "s"}</p></div></div><div class="ep-table-wrap"><table class="ep-table"><thead><tr>${columns.map((column) => `<th>${esc(column.label || column.fieldname)}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${columns.map((column) => {
			const value = row[column.fieldname];
			if (value === null || value === undefined || value === "") return "<td>—</td>";
			const formatted = formatScriptReportValue(value, column.fieldtype, column.options);
			return `<td>${esc(formatted)}</td>`;
		}).join("")}</tr>`).join("")}</tbody></table></div></section>`;
	}
	function formatScriptReportValue(value, fieldtype, options) {
		if (fieldtype === "Currency") return reportCurrency(value);
		if (["Float", "Int", "Date", "Datetime"].includes(fieldtype)) {
			return frappe.format(value, { fieldtype, options });
		}
		return value;
	}
	function renderParticipantScriptReportTable(rows) {
		const groups = [];
		const groupByParticipant = new Map();
		let currentGroup = null;
		for (const row of rows) {
			if (row.participant) {
				currentGroup = groupByParticipant.get(row.participant);
				if (!currentGroup) {
					currentGroup = { participant: row.participant, first: row, registrations: [] };
					groupByParticipant.set(row.participant, currentGroup);
					groups.push(currentGroup);
				}
				currentGroup.first = { ...currentGroup.first, ...row };
			} else if (!currentGroup) {
				currentGroup = { participant: "", first: row, registrations: [] };
				groups.push(currentGroup);
			}
			if (row.registration || row.event || row.ticket_type) currentGroup.registrations.push(row);
		}
		const participantRows = groups.map((group, index) => {
			const first = group.first;
			const registrations = group.registrations;
			const payable = registrations.reduce((sum, row) => sum + Number(row.total_payable || 0), 0);
			const paid = registrations.reduce((sum, row) => sum + Number(row.total_paid || 0), 0);
			const balance = registrations.reduce((sum, row) => sum + Number(row.balance || 0), 0);
			const eventRows = registrations.map((row) => `<tr><td>${esc(row.event || "—")}</td><td>${esc(row.ticket_type || "—")}</td><td>${esc(row.registration_date ? frappe.format(row.registration_date, { fieldtype: "Date" }) : "—")}</td><td>${esc(row.approval_status || "—")}</td><td>${esc(row.payment_status || "—")}</td><td>${esc(reportCurrency(row.total_payable || 0))}</td><td>${esc(reportCurrency(row.total_paid || 0))}</td><td>${esc(reportCurrency(row.balance || 0))}</td></tr>`).join("");
			const details = registrations.length
				? `<tr id="ep-participant-details-${index}" class="ep-participant-details-row" hidden><td colspan="10"><div class="ep-table-wrap"><table class="ep-table"><thead><tr><th>Event</th><th>Ticket</th><th>Registration date</th><th>Approval</th><th>Payment</th><th>Payable</th><th>Paid</th><th>Balance</th></tr></thead><tbody>${eventRows}</tbody></table></div></td></tr>`
				: "";
			const summaryRow = `<tr><td>${esc(first.participant_name || "—")}</td><td>${esc(group.participant || "—")}</td><td>${esc(first.email || "—")}</td><td>${esc(first.phone || "—")}</td><td>${esc(first.company || "—")}</td><td>${registrations.length}</td><td>${esc(reportCurrency(payable))}</td><td>${esc(reportCurrency(paid))}</td><td>${esc(reportCurrency(balance))}</td><td>${registrations.length ? `<button type="button" class="ep-report-expand" data-participant-expand="${index}" data-registration-count="${registrations.length}" aria-expanded="false">View registrations (${registrations.length})</button>` : "—"}</td></tr>`;
			return summaryRow + details;
		}).join("");
		return `<section class="ep-card"><div class="ep-card-head"><div><h2>Participant report</h2><p>${groups.length} participant${groups.length === 1 ? "" : "s"}; totals aggregate all registrations for each participant.</p></div></div><div class="ep-table-wrap"><table class="ep-table ep-participant-report-table"><thead><tr><th>Participant</th><th>Participant ID</th><th>Email</th><th>Phone</th><th>Company</th><th>Registrations</th><th>Total payable</th><th>Total paid</th><th>Balance</th><th>Registered events</th></tr></thead><tbody>${participantRows}</tbody></table></div></section>`;
	}
	function renderScriptReportOutput() {
		if (state.scriptReportLoading) return '<div class="ep-loading">Running report…</div>';
		if (!state.scriptReportResult) return empty("Run this report", "Set any filters, then run the standard Script Report.", "▥");
		const result = state.scriptReportResult;
		return `${result.message ? `<div class="ep-alert">${esc(result.message)}</div>` : ""}${renderScriptReportSummary(result.report_summary)}${renderScriptReportChart(result.chart)}${renderScriptReportTable(result)}`;
	}
	function renderReports() {
		if (state.role === "Event Manager") {
			const label = scriptReportDefs.find(([name]) => name === state.scriptReportName)?.[1] || "Report";
			return `${heading("Reports", "Run the standard EventPro reports.")}<div class="ep-report-tabs">${scriptReportDefs.map(([name, title]) => `<button class="ep-report-tab ${state.scriptReportName === name ? "active" : ""}" data-script-report="${esc(name)}">${esc(title)}</button>`).join("")}</div><form id="ep-script-report-form" class="ep-card"><div class="ep-card-head"><div><h2>${esc(label)}</h2><p>Use the report’s standard filters and calculations.</p></div></div><div class="ep-script-report-filters">${renderScriptReportFilters()}</div><div class="ep-form-actions"><button type="submit" class="ep-button primary" ${state.scriptReportLoading ? "disabled" : ""}>${state.scriptReportLoading ? "Running…" : "Run report"}</button></div></form><div id="ep-script-report-output">${renderScriptReportOutput()}</div>`;
		}
		const all = state.registrations;
		return `${heading("Reports", "A quick view of the data available to your role.")}<section class="ep-card"><div class="ep-card-head"><div><h2>Detailed records</h2><p>Review the records available to your role.</p></div></div>${registrationTable(all)}</section>`;
	}
	function eventForm(data = {}) {
		const tickets = data.ticket_types?.length
			? data.ticket_types
			: [{ ticket_type: "", ticket_price: "" }];
		return `${heading(data.name ? "Edit event" : "Create event", "Set event dates, registration window, capacity, and ticket types.")}
      <form id="ep-event-form" class="ep-card"><input type="hidden" name="event_name" value="${esc(data.name || "")}"><div class="ep-form-grid">
      ${field("Event name", "event_name_value", data.event_name, "text", true)}${field("Category", "event_category", data.event_category, "select", false, ["Workshop", "Conference", "Seminar"])}
      ${field("Registration opens", "registration_start_date", data.registration_start_date, "date", true)}${field("Registration closes", "registration_end_date", data.registration_end_date, "date", true)}
      ${field("Event start date", "start_date", data.start_date, "date", true)}${field("Event end date", "end_date", data.end_date, "date", true)}
      ${field("Maximum participants", "max_participant", data.max_participant, "number", false)}
      <div class="ep-field full"><label>Ticket types and prices</label><div id="ep-tickets">${tickets.map(ticketRow).join("")}</div><button type="button" class="ep-inline-link" id="ep-add-ticket">＋ Add another ticket type</button></div>
      </div><div class="ep-form-actions"><button type="button" class="ep-button" data-view="events">Cancel</button><button class="ep-button primary" type="submit">${data.name ? "Save changes" : "Create event"}</button></div></form>`;
	}
	function ticketRow(ticket = {}) {
		return `<div class="ep-ticket-row"><input name="ticket_type" placeholder="e.g. General admission" value="${esc(ticket.ticket_type)}" required><input name="ticket_price" type="number" min="0" step="0.01" placeholder="Price" value="${esc(ticket.ticket_price)}" required><button type="button" class="ep-button small danger ep-remove-ticket" aria-label="Remove ticket">×</button></div>`;
	}
	function field(label, name, value = "", type = "text", required = false, options = []) {
		let control =
			type === "select"
				? `<select name="${name}" ${required ? "required" : ""}><option value="">Choose category</option>${options.map((o) => `<option ${value === o ? "selected" : ""}>${o}</option>`).join("")}</select>`
				: `<input name="${name}" type="${type}" value="${esc(value)}" ${required ? "required" : ""} ${type === "number" ? 'min="1"' : ""}>`;
		return `<div class="ep-field"><label>${label}${required ? " *" : ""}</label>${control}</div>`;
	}
	async function showEventForm(name = "") {
		state.view = "event-form";
		renderNav();
		$("#ep-content").innerHTML = '<div class="ep-loading">Loading event…</div>';
		try {
			const data = name ? await call("get_event_details", { event_name: name }) : {};
			if (name) data.name = name;
			$("#ep-content").innerHTML = eventForm(data);
		} catch (e) {
			notifyError(e);
			navigate("events");
		}
	}
	function registrationForm() {
		return `${heading("New registration", "Select an open event, then add a new participant or find an existing one.")}<form id="ep-registration-form" class="ep-card"><div class="ep-form-grid">
      <div class="ep-field"><label>Event *</label><select id="ep-reg-event" name="event" required><option value="">Loading events…</option></select></div>
      <div class="ep-field"><label>Ticket type *</label><select id="ep-reg-ticket" name="ticket_type" required><option value="">Choose an event first</option></select></div>
      <div class="ep-field full"><label>Find existing participant</label><div class="ep-search-row"><select id="ep-participant-search-field" aria-label="Search participants by"><option value="name1">Participant name</option><option value="email">Email</option><option value="phone">Phone</option></select><input id="ep-participant-search" placeholder="Enter participant name"></div><div id="ep-participant-results"></div><input type="hidden" name="participant" id="ep-participant-id"><div id="ep-selected-participant"></div></div>
      <div class="ep-form-divider ep-field full"><b>Or enter a new participant</b></div>
      ${field("Participant name", "name1", "", "text")}${field("Email address", "email", "", "email")}${field("Phone", "phone", "", "tel")}${field("Company", "company", "", "text")}
      <div class="ep-field"><label for="ep-create-paid-amount">Amount paid</label><input id="ep-create-paid-amount" name="paid_amount" type="number" min="0" step="any" value="0"></div>
      <div class="ep-field"><label class="ep-check-label"><input type="checkbox" name="apply_discount" value="1"> Apply discount</label></div>
      <div class="ep-field" id="ep-discount-field" style="display:none"><label for="ep-discount">Discount amount *</label><input id="ep-discount" name="discount" type="number" min="0" step="any"></div>
      </div><div class="ep-form-actions"><button type="button" class="ep-button" data-view="registrations">Cancel</button><button class="ep-button primary" type="submit">Create registration</button></div></form>`;
	}
	function renderParticipants() {
		return `${heading("Participants", "Find participant records or add someone to the directory.", '<button class="ep-button primary" data-view="participant-form">＋ Add participant</button>')}<section class="ep-card"><div class="ep-card-head"><div><h2>Search directory</h2><p>Choose a field, then enter the value to find matching participants.</p></div></div><div class="ep-search-row"><select id="ep-directory-search-field" aria-label="Search participants by"><option value="name1">Participant name</option><option value="email">Email</option><option value="phone">Phone</option></select><input id="ep-directory-search" placeholder="Enter participant name"></div><div id="ep-directory-results" class="ep-table-wrap" style="margin-top:14px">${empty("Search the directory", "Enter a participant name.", "♙")}</div></section>`;
	}
	function participantForm() {
		return `${heading("Add participant", "Create a participant record for future event registrations.")}<form id="ep-participant-form" class="ep-card"><div class="ep-form-grid">${field("Full name", "name1", "", "text", true)}${field("Email address", "email", "", "email", true)}${field("Phone", "phone", "", "tel", true)}${field("Company", "company", "", "text")}</div><div class="ep-form-actions"><button type="button" class="ep-button" data-view="participants">Cancel</button><button class="ep-button primary" type="submit">Save participant</button></div></form>`;
	}
	function navigate(view) {
		state.view = view;
		const navItem = navItems.find((item) => item.id === view);
		const canOpenView = navItem && (typeof navItem.show === "function" ? navItem.show() : navItem.show);
		if (canOpenView) {
			try {
				sessionStorage.setItem("eventpro-active-tab", view);
			} catch (e) {
				// Keep navigation working if browser storage is unavailable.
			}
		}
		renderNav();
		$("#ep-content").innerHTML = '<div class="ep-loading">Loading workspace…</div>';
		const renderers = {
			dashboard: renderDashboard,
			events: renderEvents,
			registrations: renderRegistrations,
			approvals: renderApprovals,
			reports: renderReports,
			participants: renderParticipants,
			"participant-form": participantForm,
		};
		if (view === "event-form") {
			showEventForm();
			return;
		}
		if (view === "registration-form") {
			$("#ep-content").innerHTML = registrationForm();
			loadRegistrationEvents();
			return;
		}
		if (view === "reports" && state.role === "Event Manager" && !state.scriptReportOptions) {
			$("#ep-content").innerHTML = '<div class="ep-loading">Loading report filters…</div>';
			call("get_eventpro_report_filter_options")
				.then((options) => {
					state.scriptReportOptions = options;
					if (state.view === "reports") $("#ep-content").innerHTML = renderReports();
				})
				.catch((error) => {
					if (state.view === "reports") $("#ep-content").innerHTML = `<section class="ep-card"><div class="ep-alert error">${esc(errorText(error))}</div></section>`;
				});
			return;
		}
		$("#ep-content").innerHTML = (renderers[view] || renderDashboard)();
	}
	async function refreshData() {
		if (state.role === "Event Manager") {
			state.scriptReportOptions = null;
			const [events, pending] = await Promise.all([
				call("get_events"),
				call("get_pending_registrations"),
			]);
			state.events = events || [];
			state.pending = pending || [];
		} else if (state.role === "Registration Staff") {
			state.registrations = (await call("get_my_registrations")) || [];
		}
	}
	async function loadRegistrationEvents() {
		try {
			const events = await call("get_registration_events");
			const select = $("#ep-reg-event");
			if (!select) return;
			select.innerHTML =
				'<option value="">Choose an open event</option>' +
				events
					.map((e) => `<option value="${esc(e.name)}">${esc(e.event_name)}</option>`)
					.join("");
			if (!events.length)
				select.innerHTML = '<option value="">No events currently open</option>';
		} catch (e) {
			notifyError(e);
		}
	}
	async function searchParticipants(query, target, registration = false, searchField = "name1") {
		if (query.trim().length < 2) {
			target.innerHTML = registration
				? ""
				: empty("Search the directory", "Enter a name, email, or phone number.", "♙");
			return;
		}
		try {
			const rows = await call("search_participants", { search_text: query, search_field: searchField });
			if (registration)
				target.innerHTML = rows.length
					? `<div class="ep-search-results">${rows.map((p) => `<button type="button" class="ep-search-result" data-pick-participant="${esc(p.name)}" data-label="${esc(p.name1)}">${esc(p.name1)}<small>${esc(p.email)} · ${esc(p.phone)}</small></button>`).join("")}</div>`
					: empty("No matches found", "You can enter the participant details below.");
			else
				target.innerHTML = rows.length
					? `<table class="ep-table"><thead><tr><th>Participant</th><th>Email</th><th>Phone</th><th>ID</th></tr></thead><tbody>${rows.map((p) => `<tr><td><b>${esc(p.name1)}</b><div class="ep-row-id">${esc(p.company || "")}</div></td><td>${esc(p.email)}</td><td>${esc(p.phone || "—")}</td><td>${esc(p.participant_id || p.name)}</td></tr>`).join("")}</tbody></table>`
					: empty("No matches found", "Try another name, email, or phone number.");
		} catch (e) {
			target.innerHTML = `<div class="ep-alert error">${esc(errorText(e))}</div>`;
		}
	}
	function collectForm(form) {
		return Object.fromEntries(new FormData(form).entries());
	}
	function readTickets() {
		return [...$("#ep-tickets").querySelectorAll(".ep-ticket-row")].map((row) => ({
			ticket_type: row.querySelector("[name=ticket_type]").value,
			ticket_price: row.querySelector("[name=ticket_price]").value,
		}));
	}

	root.addEventListener("click", async (event) => {
		const registrationFilterCard = event.target.closest("[data-registration-filter]");
		if (registrationFilterCard) {
			const filter = registrationFilterCard.dataset.registrationFilter;
			const value = registrationFilterCard.dataset.filterValue;
			state.registrationFilters[filter] = state.registrationFilters[filter] === value ? "" : value;
			const select = $(filter === "payment" ? "#ep-registration-payment-filter" : "#ep-registration-status-filter");
			if (select) select.value = state.registrationFilters[filter];
			syncRegistrationFilterCards();
			refreshRegistrationResults();
			return;
		}
		const participantExpand = event.target.closest("[data-participant-expand]");
		if (participantExpand) {
			const detailRow = $("#ep-participant-details-" + participantExpand.dataset.participantExpand);
			if (detailRow) {
				detailRow.hidden = !detailRow.hidden;
				participantExpand.setAttribute("aria-expanded", String(!detailRow.hidden));
				participantExpand.textContent = detailRow.hidden
					? `View registrations (${participantExpand.dataset.registrationCount})`
					: "Hide registrations";
			}
			return;
		}
		if (event.target.closest("#ep-logout")) {
			const button = event.target.closest("#ep-logout");
			button.disabled = true;
			button.textContent = "Signing out…";
			frappe.call({
				method: "logout",
				type: "POST",
				callback: () => window.location.assign("/eventpro-login"),
				error: () => window.location.assign("/eventpro-login"),
			});
			return;
		}
		const scriptReport = event.target.closest("[data-script-report]");
		if (scriptReport) {
			state.scriptReportName = scriptReport.dataset.scriptReport;
			state.scriptReportFilters = {};
			state.scriptReportResult = null;
			try {
				sessionStorage.setItem("eventpro-script-report", state.scriptReportName);
			} catch (e) {
				// Keep report selection in memory when browser storage is unavailable.
			}
			$("#ep-content").innerHTML = renderReports();
			return;
		}
		const view = event.target.closest("[data-view]");
		if (view) {
			event.preventDefault();
			navigate(view.dataset.view);
			return;
		}
		if (event.target.closest("#ep-menu")) {
			const menu = event.target.closest("#ep-menu");
			if (window.matchMedia("(max-width: 720px)").matches) {
				const isOpen = $(".ep-sidebar").classList.toggle("open");
				document.querySelector(".ep-mobile-scrim")?.classList.toggle("show", isOpen);
				menu.setAttribute("aria-expanded", String(isOpen));
				menu.title = isOpen ? "Hide navigation" : "Show navigation";
				$("#ep-menu-icon").textContent = isOpen ? "‹" : "›";
			} else {
				const isExpanded = !root.classList.toggle("nav-collapsed");
				menu.setAttribute("aria-expanded", String(isExpanded));
				menu.title = isExpanded ? "Hide navigation" : "Show navigation";
				$("#ep-menu-icon").textContent = isExpanded ? "‹" : "›";
			}
			return;
		}
		const edit = event.target.closest("[data-edit-event]");
		if (edit) {
			showEventForm(edit.dataset.editEvent);
			return;
		}
		const remove = event.target.closest("[data-delete-event]");
		if (remove) {
			frappe.confirm(
				"Delete this event? Events with registrations cannot be deleted.",
				async () => {
					try {
						await call("delete_event", { event_name: remove.dataset.deleteEvent });
						await refreshData();
						navigate(state.view);
					} catch (e) {
						notifyError(e);
					}
				},
			);
			return;
		}
		const submit = event.target.closest("[data-submit]");
		if (submit) {
			try {
				await call("submit_registration_for_approval", {
					registration_name: submit.dataset.submit,
				});
				await refreshData();
				navigate(state.view);
				frappe.show_alert({
					message: "Registration submitted for approval",
					indicator: "green",
				});
			} catch (e) {
				notifyError(e);
			}
			return;
		}
		const editPaid = event.target.closest("[data-edit-paid]");
		if (editPaid) {
			state.editingPaid = editPaid.dataset.editPaid;
			navigate(state.view);
			return;
		}
		const cancelPaid = event.target.closest("[data-cancel-paid]");
		if (cancelPaid) {
			state.editingPaid = "";
			navigate(state.view);
			return;
		}
		const maxPaid = event.target.closest("[data-max-paid]");
		if (maxPaid) {
			const input = document.getElementById(`ep-paid-${maxPaid.dataset.maxPaid}`);
			if (input) {
				input.value = input.max;
				input.dispatchEvent(new Event("input", { bubbles: true }));
			}
			return;
		}
		const savePaid = event.target.closest("[data-save-paid]");
		if (savePaid) {
			const input = document.getElementById(`ep-paid-${savePaid.dataset.savePaid}`);
			if (!input || input.value === "") {
				frappe.msgprint({
					title: "Amount required",
					message: "Enter the amount received.",
					indicator: "orange",
				});
				return;
			}
			savePaid.disabled = true;
			try {
				await call("update_registration_paid_amount", {
					registration_name: savePaid.dataset.savePaid,
					paid_amount: input.value,
				});
				state.editingPaid = "";
				await refreshData();
				navigate(state.view);
				frappe.show_alert({ message: "Paid amount updated", indicator: "green" });
			} catch (e) {
				savePaid.disabled = false;
				notifyError(e);
			}
			return;
		}
		const decision = event.target.closest("[data-approve],[data-reject]");
		if (decision) {
			const action = decision.dataset.approve ? "Approve" : "Reject";
			try {
				await call("process_registration_approval", {
					registration_name: decision.dataset.approve || decision.dataset.reject,
					action,
				});
				await refreshData();
				navigate(state.view);
				frappe.show_alert({
					message: `Registration ${action.toLowerCase()}d`,
					indicator: "green",
				});
			} catch (e) {
				notifyError(e);
			}
			return;
		}
		const add = event.target.closest("#ep-add-ticket");
		if (add) {
			$("#ep-tickets").insertAdjacentHTML("beforeend", ticketRow());
			return;
		}
		const removeTicket = event.target.closest(".ep-remove-ticket");
		if (removeTicket) {
			const rows = $$(".ep-ticket-row");
			if (rows.length > 1) removeTicket.closest(".ep-ticket-row").remove();
			return;
		}
		const picked = event.target.closest("[data-pick-participant]");
		if (picked) {
			$("#ep-participant-id").value = picked.dataset.pickParticipant;
			$("#ep-selected-participant").innerHTML =
				`<div class="ep-selected">Selected participant: <b>${esc(picked.dataset.label)}</b> <button type="button" class="ep-inline-link" id="ep-clear-participant">Clear</button></div>`;
			$("#ep-participant-results").innerHTML = "";
			$("#ep-participant-search").value = picked.dataset.label;
			return;
		}
		if (event.target.closest("#ep-clear-participant")) {
			$("#ep-participant-id").value = "";
			$("#ep-selected-participant").innerHTML = "";
			$("#ep-participant-search").value = "";
			return;
		}
	});
	root.addEventListener("change", async (event) => {
		if (event.target.id === "ep-events-field") {
			state.eventsSearchField = event.target.value;
			const search = $("#ep-events-search");
			search.placeholder = `Enter ${state.eventsSearchField === "event_id" ? "event ID" : state.eventsSearchField === "event_category" ? "event type" : "event name"}`;
			const query = state.eventsSearch.trim();
			const table = $("#ep-events-table");
			if (table) table.innerHTML = eventTable(filteredEvents(), true, query ? "No matching events" : "No events yet");
		}
		if (event.target.id === "ep-registration-field") {
			state.registrationFilters.field = event.target.value;
			const search = $("#ep-registration-search");
			search.placeholder = `Enter ${state.registrationFilters.field === "event_id" ? "event ID" : state.registrationFilters.field === "participant_name" ? "participant name" : state.registrationFilters.field === "event_category" ? "event type" : "event name"}`;
			refreshRegistrationResults();
		}
		if (event.target.id === "ep-registration-payment-filter") {
			state.registrationFilters.payment = event.target.value;
			syncRegistrationFilterCards();
			refreshRegistrationResults();
		}
		if (event.target.id === "ep-registration-status-filter") {
			state.registrationFilters.status = event.target.value;
			syncRegistrationFilterCards();
			refreshRegistrationResults();
		}
		if (["ep-participant-search-field", "ep-directory-search-field"].includes(event.target.id)) {
			const registration = event.target.id === "ep-participant-search-field";
			const search = $(registration ? "#ep-participant-search" : "#ep-directory-search");
			const label = event.target.value === "name1" ? "participant name" : event.target.value === "email" ? "email" : "phone";
			search.placeholder = `Enter ${label}`;
			if (search.value.trim().length >= 2) {
				searchParticipants(search.value, $(registration ? "#ep-participant-results" : "#ep-directory-results"), registration, event.target.value);
			}
		}
		if (event.target.name === "apply_discount") {
			const discountField = $("#ep-discount-field");
			const discountInput = $("#ep-discount");
			discountField.style.display = event.target.checked ? "flex" : "none";
			discountInput.required = event.target.checked;
			if (!event.target.checked) discountInput.value = "";
		}
		if (event.target.id === "ep-reg-event") {
			const ticket = $("#ep-reg-ticket");
			ticket.innerHTML = '<option value="">Loading tickets…</option>';
			try {
				const list = await call("get_event_ticket_types", {
					event_name: event.target.value,
				});
				ticket.innerHTML =
					'<option value="">Choose ticket type</option>' +
					list
						.map(
							(t) =>
								`<option value="${esc(t.ticket_type)}">${esc(t.ticket_type)} — ${money(t.ticket_price)}</option>`,
						)
						.join("");
			} catch (e) {
				notifyError(e);
			}
		}
	});
	root.addEventListener("input", (event) => {
		if (event.target.id === "ep-registration-search") {
			state.registrationFilters.query = event.target.value;
			refreshRegistrationResults();
		}
		if (event.target.id === "ep-events-search") {
			state.eventsSearch = event.target.value;
			const query = state.eventsSearch.trim();
			const table = $("#ep-events-table");
			if (table) table.innerHTML = eventTable(filteredEvents(), true, query ? "No matching events" : "No events yet");
		}
		if (event.target.id === "ep-participant-search") {
			clearTimeout(state.searchTimer);
			state.searchTimer = setTimeout(
				() => searchParticipants(event.target.value, $("#ep-participant-results"), true, $("#ep-participant-search-field").value),
				250,
			);
		}
		if (event.target.id === "ep-directory-search") {
			clearTimeout(state.searchTimer);
			state.searchTimer = setTimeout(
				() => searchParticipants(event.target.value, $("#ep-directory-results"), false, $("#ep-directory-search-field").value),
				250,
			);
		}
	});
	root.addEventListener("submit", async (event) => {
		if (event.target.id === "ep-script-report-form") {
			event.preventDefault();
			state.scriptReportFilters = collectForm(event.target);
			state.scriptReportLoading = true;
			$("#ep-content").innerHTML = renderReports();
			try {
				state.scriptReportResult = await call("run_eventpro_script_report", {
					report_name: state.scriptReportName,
					filters: JSON.stringify(state.scriptReportFilters),
				});
			} catch (error) {
				state.scriptReportResult = { message: errorText(error), result: [], columns: [] };
			} finally {
				state.scriptReportLoading = false;
				if (state.view === "reports") $("#ep-content").innerHTML = renderReports();
			}
			return;
		}
		if (event.target.id === "ep-event-form") {
			event.preventDefault();
			const data = collectForm(event.target);
			const tickets = readTickets();
			const documentName = data.event_name || "";
			const duration =
				Math.max(
					0,
					Math.floor(
						(new Date(`${data.end_date}T00:00:00`) -
							new Date(`${data.start_date}T00:00:00`)) /
							86400000,
					) + 1,
				) * 86400;
			const sharedArgs = {
				event_category: data.event_category,
				registration_start_date: data.registration_start_date,
				registration_end_date: data.registration_end_date,
				start_date: data.start_date,
				end_date: data.end_date,
				duration,
				max_participant: data.max_participant,
				ticket_types: JSON.stringify(tickets),
			};
			try {
				if (documentName) {
					await call("update_event", {
						...sharedArgs,
						event_name: documentName,
						event_name_value: data.event_name_value,
					});
					frappe.show_alert({ message: "Event updated", indicator: "green" });
				} else {
					await call("create_event", {
						...sharedArgs,
						event_name: data.event_name_value,
					});
					frappe.show_alert({ message: "Event created", indicator: "green" });
				}
				await refreshData();
				navigate("events");
			} catch (e) {
				notifyError(e);
			}
		}
		if (event.target.id === "ep-registration-form") {
			event.preventDefault();
			const data = collectForm(event.target);
			console.log("Before checkbox conversion:", data.apply_discount);
			data.apply_discount = !!event.target.querySelector("[name=apply_discount]").checked;


			console.log("After checkbox conversion:", data.apply_discount);
			console.log("Data type:", typeof data.apply_discount);
			const participant = data.participant;
			delete data.participant;
			if (participant) data.participant = participant;
			else if (!data.name1 || !data.email || !data.phone) {
				frappe.msgprint({
					title: "Participant details required",
					message:
						"Select an existing participant or enter their name, email, and phone.",
					indicator: "orange",
				});
				return;
			}
			try {
				console.log("Final API arguments:", data);
				await call("create_registration", data);
				await refreshData();
				navigate("registrations");
				frappe.show_alert({
					message: "Registration created as a draft",
					indicator: "green",
				});
			} catch (e) {
				notifyError(e);
			}
		}
		if (event.target.id === "ep-participant-form") {
			event.preventDefault();
			try {
				await call("create_participant", collectForm(event.target));
				navigate("participants");
				frappe.show_alert({ message: "Participant added", indicator: "green" });
			} catch (e) {
				notifyError(e);
			}
		}
	});
	document.body.insertAdjacentHTML("beforeend", '<div class="ep-mobile-scrim"></div>');
	document.body.addEventListener("click", (event) => {
		if (event.target.classList.contains("ep-mobile-scrim")) {
			$(".ep-sidebar").classList.remove("open");
			$("#ep-menu").setAttribute("aria-expanded", "false");
			$("#ep-menu").title = "Show navigation";
			$("#ep-menu-icon").textContent = "›";
			event.target.classList.remove("show");
		}
	});
	async function start() {
		try {
			state.role = await call("get_employee_portal_role");
			state.user = await call("get_eventpro_user_name");
			if (state.role === "Event Manager") {
				try {
					const reportName = sessionStorage.getItem("eventpro-script-report");
					if (scriptReportDefs.some(([name]) => name === reportName)) state.scriptReportName = reportName;
				} catch (e) {
					// Use the Staff report when browser storage is unavailable.
				}
			}
			if (["Administrator", "Event Manager"].includes(state.role)) $("#ep-admin-desk").hidden = false;
			$("#ep-user-name").textContent = state.user;
			$("#ep-user-role").textContent = state.role;
			$("#ep-avatar").textContent = state.user.charAt(0).toUpperCase();
			renderNav();
			await refreshData();
			let savedView = "dashboard";
			try {
				savedView = sessionStorage.getItem("eventpro-active-tab") || "dashboard";
			} catch (e) {
				// Use the dashboard when browser storage is unavailable.
			}
			const canRestoreView = navItems.some((item) =>
				item.id === savedView && (typeof item.show === "function" ? item.show() : item.show),
			);
			navigate(canRestoreView ? savedView : "dashboard");
		} catch (e) {
			$("#ep-content").innerHTML =
				`${heading("Sign in to EventPro", "This workspace is available to Event Manager and Registration Staff roles.")}<section class="ep-card"><div class="ep-alert error">${esc(errorText(e))}</div><a class="ep-button primary" href="/eventpro-login">Sign in</a></section>`;
			$("#ep-user-name").textContent = "Guest";
			$("#ep-user-role").textContent = "Sign in required";
		}
	}
	start();
})();
