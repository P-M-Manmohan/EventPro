(() => {
  const loginRoot = document.getElementById('eventpro-login');
  if (loginRoot) {
    const form = document.getElementById('ep-login-form');
    const errorBox = document.getElementById('ep-login-error');
    if (window.frappe?.session?.user && window.frappe.session.user !== 'Guest') {
      window.location.replace('/eventpro');
      return;
    }
    form.addEventListener('submit', event => {
      event.preventDefault();
      errorBox.hidden = true;
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      submit.textContent = 'Signing in…';
      const body = new URLSearchParams({ usr: form.elements.usr.value, pwd: form.elements.pwd.value });
      fetch('/api/method/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'Accept': 'application/json' },
        body: body.toString()
      }).then(async response => {
        let result = {};
        try { result = await response.json(); } catch (_) { /* handled as a failed login below */ }
        if (!response.ok || result.exc || result.exc_type) {
          throw new Error(result.message || 'Check your username and password and try again.');
        }
        window.location.assign('/eventpro');
      }).catch(error => {
        errorBox.textContent = error.message || 'Unable to sign in. Please try again.';
        errorBox.hidden = false;
        submit.disabled = false;
        submit.textContent = 'Sign in';
      });
    });
    return;
  }
  const root = document.getElementById('eventpro-app');
  if (!root || !window.frappe) return;

  const API = 'eventproapp.api.';
  const state = { role: null, user: '', view: 'dashboard', events: [], registrations: [], pending: [], editingPaid: '', searchTimer: null };
  const $ = (selector, node = root) => node.querySelector(selector);
  const $$ = (selector, node = root) => [...node.querySelectorAll(selector)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const date = value => value ? frappe.datetime.str_to_user(value) : '—';
  const money = value => frappe.format(value || 0, { fieldtype: 'Currency' });
  const call = (method, args = {}) => new Promise((resolve, reject) => frappe.call({ method: API + method, args, callback: r => resolve(r.message), error: e => reject(e) }));
  const statusClass = value => ({'Approved':'green','Paid':'green','Completed':'green','Registration Open':'green','Pending Approval':'amber','Upcoming':'blue','Draft':'gray','Unpaid':'amber','Rejected':'red','Registration Closed':'gray','In-Progress':'blue','Partially Paid':'amber'}[value] || 'gray');
  const status = value => `<span class="ep-status ${statusClass(value)}">${esc(value || 'Unknown')}</span>`;
  const errorText = error => error?.message || error?._server_messages && JSON.parse(error._server_messages)[0] || 'Something went wrong. Please try again.';
  const notifyError = error => { frappe.msgprint({ title: 'Unable to complete action', message: esc(errorText(error)), indicator: 'red' }); };
  const navItems = [
    {id:'dashboard',label:'Dashboard',icon:'▦',show:true},
    {id:'events',label:'Events',icon:'◷',show:()=>state.role==='Event Manager'},
    {id:'registrations',label:'Event Registrations',icon:'▤',show:()=>state.role==='Registration Staff'},
    {id:'participants',label:'Participants',icon:'♙',show:()=>state.role==='Registration Staff'},
    {id:'approvals',label:'Registration Approvals',icon:'✓',show:()=>state.role==='Event Manager'},
    {id:'reports',label:'Reports',icon:'▥',show:()=>state.role!=='Administrator'}
  ];

  function renderNav() {
    $('#ep-navigation').innerHTML = navItems.filter(item => typeof item.show === 'function' ? item.show() : item.show)
      .map(item => `<button class="ep-nav-item ${state.view===item.id?'active':''}" data-view="${item.id}"><span class="ep-nav-icon">${item.icon}</span>${item.label}</button>`).join('');
    $('#ep-current-section').textContent = (navItems.find(item => item.id===state.view)||navItems[0]).label;
  }
  function heading(title, description, action = '') {
    return `<div class="ep-page-head"><div><div class="ep-eyebrow">EVENTPRO WORKSPACE</div><h1>${title}</h1><p>${description}</p></div>${action?`<div class="ep-actions">${action}</div>`:''}</div>`;
  }
  function stat(label,value,icon,meta='Workspace overview') {
    return `<article class="ep-stat"><span class="ep-stat-icon">${icon}</span><div class="ep-stat-label">${label}</div><div class="ep-stat-value">${value}</div><div class="ep-stat-meta">${meta}</div></article>`;
  }
  function empty(title, detail, icon='◌') { return `<div class="ep-empty"><div class="ep-empty-icon">${icon}</div><b>${title}</b>${detail}</div>`; }
  function eventTable(rows, actions = true) {
    if (!rows.length) return empty('No events yet','Create an event to start building your program.','◷');
    return `<div class="ep-table-wrap"><table class="ep-table"><thead><tr><th>Event</th><th>Category</th><th>Dates</th><th>Capacity</th><th>Status</th>${actions?'<th></th>':''}</tr></thead><tbody>${rows.map(e=>`<tr><td><b>${esc(e.event_name)}</b><div class="ep-row-id">${esc(e.event_id||e.name)}</div></td><td>${esc(e.event_category||'—')}</td><td>${date(e.start_date)}${e.end_date&&e.end_date!==e.start_date?` – ${date(e.end_date)}`:''}</td><td>${esc(e.max_participant||'—')}</td><td>${status(e.event_status)}</td>${actions?`<td><div class="ep-actions"><button class="ep-button small" data-edit-event="${esc(e.name)}">Edit</button><button class="ep-button small danger" data-delete-event="${esc(e.name)}">Delete</button></div></td>`:''}</tr>`).join('')}</tbody></table></div>`;
  }
  function registrationTable(rows, options = {}) {
    if (!rows.length) return empty(options.pending?'Nothing to approve':'No registrations found',options.pending?'New submissions will appear here.':'Create a registration to see it here.','▤');
    const tableRows = rows.map(r => {
      const paid = Number(r.paid_amount || 0);
      const total = Number(r.total_amount ?? r.ticket_amount ?? 0);
      const canEditPaid = !options.pending && paid < total;
      const editorOpen = state.editingPaid === r.name;
      const actions = options.pending
        ? `<div class="ep-actions"><button class="ep-button small primary" data-approve="${esc(r.name)}">Approve</button><button class="ep-button small danger" data-reject="${esc(r.name)}">Reject</button></div>`
        : `<div class="ep-actions">${r.registration_status==='Draft'?`<button class="ep-button small" data-submit="${esc(r.name)}">Submit for approval</button>`:''}${canEditPaid?`<button class="ep-button small" data-edit-paid="${esc(r.name)}">${editorOpen?'Editing payment':'Update paid amount'}</button>`:''}</div>`;
      const row = `<tr><td><b>${esc(r.reg_id||r.name)}</b><div class="ep-row-id">${date(r.registraton_date||r.registration_date)}</div></td><td>${esc(r.participant_name||r.participant||'—')}</td><td>${esc(r.event_name||r.event||'—')}</td><td>${esc(r.ticket_type||'—')}</td><td>${money(total)}</td><td><b>${money(paid)}</b><div class="ep-row-id">of ${money(total)}</div></td><td>${status(r.payment_status)}</td><td>${status(r.registration_status)}</td><td>${actions}</td></tr>`;
      const editor = editorOpen ? `<tr class="ep-paid-editor-row"><td colspan="9"><div class="ep-paid-editor"><label for="ep-paid-${esc(r.name)}">Amount paid</label><input id="ep-paid-${esc(r.name)}" type="number" min="0" max="${total}" step="any" value="${paid}"><button type="button" class="ep-button small" data-max-paid="${esc(r.name)}">Use maximum</button><button type="button" class="ep-button small primary" data-save-paid="${esc(r.name)}">Save amount</button><button type="button" class="ep-button small" data-cancel-paid="${esc(r.name)}">Cancel</button><span class="ep-paid-hint">Maximum ${money(total)}</span></div></td></tr>` : '';
      return row + editor;
    }).join('');
    return `<div class="ep-table-wrap"><table class="ep-table"><thead><tr><th>Registration</th><th>Participant</th><th>Event</th><th>Ticket</th><th>Total</th><th>Paid</th><th>Payment</th><th>Status</th><th></th></tr></thead><tbody>${tableRows}</tbody></table></div>`;
  }
  function renderDashboard() {
    const name = state.user.split(' ')[0] || 'there';
    if (state.role === 'Administrator') {
      return `${heading(`Welcome, ${esc(name)}`, 'Your EventPro administrator session is ready.')}
        <section class="ep-card"><div class="ep-card-head"><div><h2>Administrator access</h2><p>Open the Frappe Desk to manage site setup and administrative tools.</p></div><a class="ep-button primary" href="/app">Open Desk ↗</a></div></section>`;
    }
    if (state.role === 'Event Manager') {
      return `${heading(`Welcome back, ${esc(name)}`, 'Here’s what is happening across your events today.', '<button class="ep-button primary" data-view="event-form">＋ Create event</button>')}
        <div class="ep-grid">${stat('Total events',state.events.length,'◷','Across your program')}${stat('Registration open',state.events.filter(e=>e.event_status==='Registration Open').length,'↗','Accepting participants')}${stat('Upcoming',state.events.filter(e=>e.event_status==='Upcoming').length,'⌁','Scheduled events')}${stat('Needs approval',state.pending.length,'✓','Awaiting your review')}</div>
        <section class="ep-card"><div class="ep-card-head"><div><h2>Events</h2><p>Manage your event schedule and registration windows.</p></div><button class="ep-button" data-view="events">View all events →</button></div>${eventTable(state.events.slice(0,6),true)}</section>
        <section class="ep-card"><div class="ep-card-head"><div><h2>Pending approvals</h2><p>Review registration requests from your team.</p></div><button class="ep-button" data-view="approvals">Open approvals →</button></div>${registrationTable(state.pending.slice(0,5),{pending:true})}</section>`;
    }
    return `${heading(`Welcome back, ${esc(name)}`, 'Your registration workspace is ready.', '<button class="ep-button primary" data-view="registration-form">＋ New registration</button>')}
      <div class="ep-grid">${stat('Registrations',state.registrations.length,'▤','Your recent records')}${stat('Drafts',state.registrations.filter(r=>r.registration_status==='Draft').length,'◷','Ready to submit')}${stat('Pending approval',state.registrations.filter(r=>r.registration_status==='Pending Approval').length,'✓','Submitted for review')}${stat('Approved',state.registrations.filter(r=>r.registration_status==='Approved').length,'✦','Confirmed registrations')}</div>
      <section class="ep-card"><div class="ep-card-head"><div><h2>Recent registrations</h2><p>Track participant sign-ups and approval status.</p></div><button class="ep-button" data-view="registrations">View all →</button></div>${registrationTable(state.registrations.slice(0,8))}</section>`;
  }
  function renderEvents() { return `${heading('Events','Create and manage the events in your program.','<button class="ep-button primary" data-view="event-form">＋ Create event</button>')}<section class="ep-card"><div class="ep-card-head"><div><h2>All events</h2><p>${state.events.length} event${state.events.length===1?'':'s'} in your workspace</p></div></div>${eventTable(state.events)}</section>`; }
  function renderRegistrations() { return `${heading('Event registrations','Create participant registrations and track their progress.','<button class="ep-button primary" data-view="registration-form">＋ New registration</button>')}<section class="ep-card"><div class="ep-card-head"><div><h2>All registrations</h2><p>Draft, submitted, and approved records.</p></div></div>${registrationTable(state.registrations)}</section>`; }
  function renderApprovals() { return `${heading('Registration approvals','Review submissions and record an approval decision.')}<section class="ep-card"><div class="ep-card-head"><div><h2>Waiting for review</h2><p>${state.pending.length} submission${state.pending.length===1?'':'s'} pending</p></div></div>${registrationTable(state.pending,{pending:true})}</section>`; }
  function renderReports() {
    const all = state.role==='Event Manager'?state.pending:state.registrations;
    const events = state.events;
    const reportTiles = state.role==='Event Manager'?[
      ['Event overview',`${events.length} events`,`Registration open: ${events.filter(e=>e.event_status==='Registration Open').length}`],
      ['Registration approvals',`${state.pending.length} pending`,`Submissions awaiting your decision.`]
    ]:[['Registration overview',`${state.registrations.length} records`,`Approved: ${state.registrations.filter(r=>r.registration_status==='Approved').length}`],['Payment status',`${state.registrations.filter(r=>r.payment_status==='Paid').length} paid`,`Unpaid: ${state.registrations.filter(r=>r.payment_status==='Unpaid').length}`]];
    return `${heading('Reports','A quick view of the data available to your role.')}<div class="ep-grid">${reportTiles.map(([label,value,meta])=>`<article class="ep-stat"><div class="ep-stat-label">${label}</div><div class="ep-stat-value">${value}</div><div class="ep-stat-meta">${meta}</div></article>`).join('')}</div><section class="ep-card"><div class="ep-card-head"><div><h2>Detailed records</h2><p>Review the records available to your role.</p></div></div>${state.role==='Event Manager'?eventTable(events,false):registrationTable(all)}</section>`;
  }
  function eventForm(data = {}) {
    const tickets = data.ticket_types?.length ? data.ticket_types : [{ticket_type:'',ticket_price:''}];
    return `${heading(data.name?'Edit event':'Create event','Set event dates, registration window, capacity, and ticket types.')}
      <form id="ep-event-form" class="ep-card"><input type="hidden" name="event_name" value="${esc(data.name||'')}"><div class="ep-form-grid">
      ${field('Event name','event_name_value',data.event_name,'text',true)}${field('Category','event_category',data.event_category,'select',false,['Workshop','Conference','Seminar'])}
      ${field('Registration opens','registration_start_date',data.registration_start_date,'date',true)}${field('Registration closes','registration_end_date',data.registration_end_date,'date',true)}
      ${field('Event start date','start_date',data.start_date,'date',true)}${field('Event end date','end_date',data.end_date,'date',true)}
      ${field('Maximum participants','max_participant',data.max_participant,'number',false)}
      <div class="ep-field full"><label>Ticket types and prices</label><div id="ep-tickets">${tickets.map(ticketRow).join('')}</div><button type="button" class="ep-inline-link" id="ep-add-ticket">＋ Add another ticket type</button></div>
      </div><div class="ep-form-actions"><button type="button" class="ep-button" data-view="events">Cancel</button><button class="ep-button primary" type="submit">${data.name?'Save changes':'Create event'}</button></div></form>`;
  }
  function ticketRow(ticket={}) { return `<div class="ep-ticket-row"><input name="ticket_type" placeholder="e.g. General admission" value="${esc(ticket.ticket_type)}" required><input name="ticket_price" type="number" min="0" step="0.01" placeholder="Price" value="${esc(ticket.ticket_price)}" required><button type="button" class="ep-button small danger ep-remove-ticket" aria-label="Remove ticket">×</button></div>`; }
  function field(label,name,value='',type='text',required=false,options=[]) {
    let control = type==='select'?`<select name="${name}" ${required?'required':''}><option value="">Choose category</option>${options.map(o=>`<option ${value===o?'selected':''}>${o}</option>`).join('')}</select>`:`<input name="${name}" type="${type}" value="${esc(value)}" ${required?'required':''} ${type==='number'?'min="1"':''}>`;
    return `<div class="ep-field"><label>${label}${required?' *':''}</label>${control}</div>`;
  }
  async function showEventForm(name='') { state.view='event-form'; renderNav(); $('#ep-content').innerHTML='<div class="ep-loading">Loading event…</div>'; try { const data=name?await call('get_event_details',{event_name:name}):{}; if(name)data.name=name; $('#ep-content').innerHTML=eventForm(data); } catch(e){ notifyError(e); navigate('events'); } }
  function registrationForm() {
    return `${heading('New registration','Select an open event, then add a new participant or find an existing one.')}<form id="ep-registration-form" class="ep-card"><div class="ep-form-grid">
      <div class="ep-field"><label>Event *</label><select id="ep-reg-event" name="event" required><option value="">Loading events…</option></select></div>
      <div class="ep-field"><label>Ticket type *</label><select id="ep-reg-ticket" name="ticket_type" required><option value="">Choose an event first</option></select></div>
      <div class="ep-field full"><label>Find existing participant</label><input id="ep-participant-search" placeholder="Search by name, email, or phone"><div id="ep-participant-results"></div><input type="hidden" name="participant" id="ep-participant-id"><div id="ep-selected-participant"></div></div>
      <div class="ep-form-divider ep-field full"><b>Or enter a new participant</b></div>
      ${field('Participant name','name1','','text')}${field('Email address','email','','email')}${field('Phone','phone','','tel')}${field('Company','company','','text')}
      ${field('Discount amount','discount','0','number')}
      <div class="ep-field"><label for="ep-create-paid-amount">Amount paid</label><input id="ep-create-paid-amount" name="paid_amount" type="number" min="0" step="any" value="0"></div>
      <div class="ep-field"><label class="ep-check-label"><input type="checkbox" name="apply_discount" value="1"> Apply discount</label></div>
      </div><div class="ep-form-actions"><button type="button" class="ep-button" data-view="registrations">Cancel</button><button class="ep-button primary" type="submit">Create registration</button></div></form>`;
  }
  function renderParticipants() {
    return `${heading('Participants','Find participant records or add someone to the directory.','<button class="ep-button primary" data-view="participant-form">＋ Add participant</button>')}<section class="ep-card"><div class="ep-card-head"><div><h2>Search directory</h2><p>Search by participant name, email, or phone number.</p></div></div><div class="ep-field"><input id="ep-directory-search" placeholder="Type at least 2 characters to search"></div><div id="ep-directory-results" class="ep-table-wrap" style="margin-top:14px">${empty('Search the directory','Enter a name, email, or phone number.','♙')}</div></section>`;
  }
  function participantForm() { return `${heading('Add participant','Create a participant record for future event registrations.')}<form id="ep-participant-form" class="ep-card"><div class="ep-form-grid">${field('Full name','name1','','text',true)}${field('Email address','email','','email',true)}${field('Phone','phone','','tel',true)}${field('Company','company','','text')}</div><div class="ep-form-actions"><button type="button" class="ep-button" data-view="participants">Cancel</button><button class="ep-button primary" type="submit">Save participant</button></div></form>`; }
  function navigate(view) {
    state.view=view; renderNav(); $('#ep-content').innerHTML='<div class="ep-loading">Loading workspace…</div>';
    const renderers={dashboard:renderDashboard,events:renderEvents,registrations:renderRegistrations,approvals:renderApprovals,reports:renderReports,participants:renderParticipants,'participant-form':participantForm};
    if(view==='event-form'){showEventForm();return;} if(view==='registration-form'){ $('#ep-content').innerHTML=registrationForm(); loadRegistrationEvents();return; }
    $('#ep-content').innerHTML=(renderers[view]||renderDashboard)();
  }
  async function refreshData() {
    if(state.role==='Event Manager') {
      const [events,pending]=await Promise.all([call('get_events'),call('get_pending_registrations')]); state.events=events||[];state.pending=pending||[];
    } else if(state.role==='Registration Staff') {
      state.registrations=await call('get_my_registrations')||[];
    }
  }
  async function loadRegistrationEvents() {
    try { const events=await call('get_registration_events'); const select=$('#ep-reg-event'); if(!select)return; select.innerHTML='<option value="">Choose an open event</option>'+events.map(e=>`<option value="${esc(e.name)}">${esc(e.event_name)}</option>`).join(''); if(!events.length) select.innerHTML='<option value="">No events currently open</option>'; }
    catch(e){notifyError(e);}
  }
  async function searchParticipants(query,target,registration=false) {
    if(query.trim().length<2){target.innerHTML=registration?'':empty('Search the directory','Enter a name, email, or phone number.','♙');return;}
    try {const rows=await call('search_participants',{search_text:query});
      if(registration) target.innerHTML=rows.length?`<div class="ep-search-results">${rows.map(p=>`<button type="button" class="ep-search-result" data-pick-participant="${esc(p.name)}" data-label="${esc(p.name1)}">${esc(p.name1)}<small>${esc(p.email)} · ${esc(p.phone)}</small></button>`).join('')}</div>`:empty('No matches found','You can enter the participant details below.');
      else target.innerHTML=rows.length?`<table class="ep-table"><thead><tr><th>Participant</th><th>Email</th><th>Phone</th><th>ID</th></tr></thead><tbody>${rows.map(p=>`<tr><td><b>${esc(p.name1)}</b><div class="ep-row-id">${esc(p.company||'')}</div></td><td>${esc(p.email)}</td><td>${esc(p.phone||'—')}</td><td>${esc(p.participant_id||p.name)}</td></tr>`).join('')}</tbody></table>`:empty('No matches found','Try another name, email, or phone number.');
    } catch(e){ target.innerHTML=`<div class="ep-alert error">${esc(errorText(e))}</div>`; }
  }
  function collectForm(form) { return Object.fromEntries(new FormData(form).entries()); }
  function readTickets() { return [...$('#ep-tickets').querySelectorAll('.ep-ticket-row')].map(row=>({ticket_type:row.querySelector('[name=ticket_type]').value,ticket_price:row.querySelector('[name=ticket_price]').value})); }

  root.addEventListener('click', async event => {
    if (event.target.closest('#ep-logout')) {
      const button = event.target.closest('#ep-logout');
      button.disabled = true;
      button.textContent = 'Signing out…';
      frappe.call({ method: 'logout', type: 'POST', callback: () => window.location.assign('/eventpro-login'), error: () => window.location.assign('/eventpro-login') });
      return;
    }
    const view=event.target.closest('[data-view]'); if(view){event.preventDefault();navigate(view.dataset.view);return;}
    if(event.target.closest('#ep-menu')) { $('.ep-sidebar').classList.toggle('open'); $('.ep-mobile-scrim').classList.toggle('show'); return; }
    const edit=event.target.closest('[data-edit-event]'); if(edit){showEventForm(edit.dataset.editEvent);return;}
    const remove=event.target.closest('[data-delete-event]'); if(remove){frappe.confirm('Delete this event? Events with registrations cannot be deleted.',async()=>{try{await call('delete_event',{event_name:remove.dataset.deleteEvent});await refreshData();navigate(state.view);}catch(e){notifyError(e);}});return;}
    const submit=event.target.closest('[data-submit]'); if(submit){try{await call('submit_registration_for_approval',{registration_name:submit.dataset.submit});await refreshData();navigate(state.view);frappe.show_alert({message:'Registration submitted for approval',indicator:'green'});}catch(e){notifyError(e);}return;}
    const editPaid=event.target.closest('[data-edit-paid]');if(editPaid){state.editingPaid=editPaid.dataset.editPaid;navigate(state.view);return;}
    const cancelPaid=event.target.closest('[data-cancel-paid]');if(cancelPaid){state.editingPaid='';navigate(state.view);return;}
    const maxPaid=event.target.closest('[data-max-paid]');if(maxPaid){const input=document.getElementById(`ep-paid-${maxPaid.dataset.maxPaid}`);if(input){input.value=input.max;input.dispatchEvent(new Event('input',{bubbles:true}));}return;}
    const savePaid=event.target.closest('[data-save-paid]');if(savePaid){const input=document.getElementById(`ep-paid-${savePaid.dataset.savePaid}`);if(!input||input.value===''){frappe.msgprint({title:'Amount required',message:'Enter the amount received.',indicator:'orange'});return;}savePaid.disabled=true;try{await call('update_registration_paid_amount',{registration_name:savePaid.dataset.savePaid,paid_amount:input.value});state.editingPaid='';await refreshData();navigate(state.view);frappe.show_alert({message:'Paid amount updated',indicator:'green'});}catch(e){savePaid.disabled=false;notifyError(e);}return;}
    const decision=event.target.closest('[data-approve],[data-reject]');if(decision){const action=decision.dataset.approve?'Approve':'Reject';try{await call('process_registration_approval',{registration_name:decision.dataset.approve||decision.dataset.reject,action});await refreshData();navigate(state.view);frappe.show_alert({message:`Registration ${action.toLowerCase()}d`,indicator:'green'});}catch(e){notifyError(e);}return;}
    const add=event.target.closest('#ep-add-ticket');if(add){$('#ep-tickets').insertAdjacentHTML('beforeend',ticketRow());return;}
    const removeTicket=event.target.closest('.ep-remove-ticket');if(removeTicket){const rows=$$('.ep-ticket-row');if(rows.length>1)removeTicket.closest('.ep-ticket-row').remove();return;}
    const picked=event.target.closest('[data-pick-participant]');if(picked){$('#ep-participant-id').value=picked.dataset.pickParticipant;$('#ep-selected-participant').innerHTML=`<div class="ep-selected">Selected participant: <b>${esc(picked.dataset.label)}</b> <button type="button" class="ep-inline-link" id="ep-clear-participant">Clear</button></div>`;$('#ep-participant-results').innerHTML='';$('#ep-participant-search').value=picked.dataset.label;return;}
    if(event.target.closest('#ep-clear-participant')){$('#ep-participant-id').value='';$('#ep-selected-participant').innerHTML='';$('#ep-participant-search').value='';return;}
  });
  root.addEventListener('change', async event=>{if(event.target.id==='ep-reg-event'){const ticket=$('#ep-reg-ticket');ticket.innerHTML='<option value="">Loading tickets…</option>';try{const list=await call('get_event_ticket_types',{event_name:event.target.value});ticket.innerHTML='<option value="">Choose ticket type</option>'+list.map(t=>`<option value="${esc(t.ticket_type)}">${esc(t.ticket_type)} — ${money(t.ticket_price)}</option>`).join('');}catch(e){notifyError(e);}}});
  root.addEventListener('input', event=>{if(event.target.id==='ep-participant-search'){clearTimeout(state.searchTimer);state.searchTimer=setTimeout(()=>searchParticipants(event.target.value,$('#ep-participant-results'),true),250);}if(event.target.id==='ep-directory-search'){clearTimeout(state.searchTimer);state.searchTimer=setTimeout(()=>searchParticipants(event.target.value,$('#ep-directory-results')),250);}});
  root.addEventListener('submit',async event=>{
    if (event.target.id === 'ep-event-form') {
      event.preventDefault();
      const data = collectForm(event.target);
      const tickets = readTickets();
      const documentName = data.event_name || '';
      const duration = Math.max(0, Math.floor((new Date(`${data.end_date}T00:00:00`) - new Date(`${data.start_date}T00:00:00`)) / 86400000) + 1) * 86400;
      const sharedArgs = {
        event_category: data.event_category,
        registration_start_date: data.registration_start_date,
        registration_end_date: data.registration_end_date,
        start_date: data.start_date,
        end_date: data.end_date,
        duration,
        max_participant: data.max_participant,
        ticket_types: JSON.stringify(tickets)
      };
      try {
        if (documentName) {
          await call('update_event', { ...sharedArgs, event_name: documentName, event_name_value: data.event_name_value });
          frappe.show_alert({ message: 'Event updated', indicator: 'green' });
        } else {
          await call('create_event', { ...sharedArgs, event_name: data.event_name_value });
          frappe.show_alert({ message: 'Event created', indicator: 'green' });
        }
        await refreshData();
        navigate('events');
      } catch (e) {
        notifyError(e);
      }
    }
    if(event.target.id==='ep-registration-form'){event.preventDefault();const data=collectForm(event.target);data.apply_discount=!!event.target.querySelector('[name=apply_discount]').checked;const participant=data.participant;delete data.participant;if(participant)data.participant=participant;else if(!data.name1||!data.email||!data.phone){frappe.msgprint({title:'Participant details required',message:'Select an existing participant or enter their name, email, and phone.',indicator:'orange'});return;}try{await call('create_registration',data);await refreshData();navigate('registrations');frappe.show_alert({message:'Registration created as a draft',indicator:'green'});}catch(e){notifyError(e);}}
    if(event.target.id==='ep-participant-form'){event.preventDefault();try{await call('create_participant',collectForm(event.target));navigate('participants');frappe.show_alert({message:'Participant added',indicator:'green'});}catch(e){notifyError(e);}}
  });
  document.body.insertAdjacentHTML('beforeend','<div class="ep-mobile-scrim"></div>');
  document.body.addEventListener('click',event=>{if(event.target.classList.contains('ep-mobile-scrim')){$('.ep-sidebar').classList.remove('open');event.target.classList.remove('show');}});
  async function start() {
    try {
      state.role=await call('get_employee_portal_role');state.user=await call('get_eventpro_user_name');
      if(state.role==='Administrator')$('#ep-admin-desk').hidden=false;
      $('#ep-user-name').textContent=state.user;$('#ep-user-role').textContent=state.role;$('#ep-avatar').textContent=state.user.charAt(0).toUpperCase();
      renderNav();await refreshData();navigate('dashboard');
    } catch(e) {$('#ep-content').innerHTML=`${heading('Sign in to EventPro','This workspace is available to Event Manager and Registration Staff roles.')}<section class="ep-card"><div class="ep-alert error">${esc(errorText(e))}</div><a class="ep-button primary" href="/eventpro-login">Sign in</a></section>`;$('#ep-user-name').textContent='Guest';$('#ep-user-role').textContent='Sign in required';}
  }
  start();
})();
