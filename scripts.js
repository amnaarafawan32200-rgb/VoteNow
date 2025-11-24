/* scripts.js
   Frontend-only demo logic using localStorage.
   - simple "auth" system (voter registration + login)
   - admin login (demo admin)
   - create polls + candidates
   - vote & live results
   - simple client-side validation
*/

/* UTIL */
const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));

/* ====== Data helpers: localStorage wrappers ====== */
const DB = {
  get(key){ return JSON.parse(localStorage.getItem(key) || 'null'); },
  set(key, val){ localStorage.setItem(key, JSON.stringify(val)); },
  ensureDefaults(){
    if(!this.get('voters')) this.set('voters', []); // {id,email,name,password}
    if(!this.get('polls')) this.set('polls', []);   // {id,title,candidates:[{id,name,votes}],open}
    if(!this.get('votes')) this.set('votes', []);   // {pollId, voterId, candidateId, timestamp}
    if(!this.get('admin')) this.set('admin', {email:'admin@votenow', password:'admin123'});
  },
  uid(prefix='id'){ return prefix + '_' + Math.random().toString(36).slice(2,9); }
};
DB.ensureDefaults();

/* ====== Voter Registration & Login ====== */
function registerVoter(form){
  const name = form.querySelector('[name=name]').value.trim();
  const email = form.querySelector('[name=email]').value.trim().toLowerCase();
  const password = form.querySelector('[name=password]').value.trim();
  if(!name || !email || !password){ alert('Please fill all fields'); return false; }
  const voters = DB.get('voters');
  if(voters.some(v=>v.email===email)){ alert('An account with that email already exists'); return false; }
  const id = DB.uid('v');
  voters.push({id, name, email, password});
  DB.set('voters', voters);
  alert('Registration successful! You can login now.');
  window.location.href = 'voter-login.html';
  return true;
}

function loginVoter(form){
  const email = form.querySelector('[name=email]').value.trim().toLowerCase();
  const password = form.querySelector('[name=password]').value.trim();
  const voters = DB.get('voters');
  const found = voters.find(v => v.email === email && v.password === password);
  if(!found) { alert('Invalid credentials'); return false; }
  sessionStorage.setItem('voter', JSON.stringify(found)); // simple session
  window.location.href = 'vote.html';
  return true;
}

function loginAdmin(form){
  const email = form.querySelector('[name=email]').value.trim().toLowerCase();
  const password = form.querySelector('[name=password]').value.trim();
  const admin = DB.get('admin');
  if(email === admin.email && password === admin.password){
    sessionStorage.setItem('admin', JSON.stringify({email}));
    window.location.href = 'admin-dashboard.html';
    return true;
  } else {
    alert('Invalid admin credentials');
    return false;
  }
}

/* ====== Poll Management (Admin) ====== */
function createPoll(form){
  const title = form.querySelector('[name=title]').value.trim();
  const candidatesText = form.querySelector('[name=candidates]').value.trim();
  if(!title || !candidatesText){ alert('Fill title and candidates'); return false; }
  const candidates = candidatesText.split('\n').map(n=>n.trim()).filter(Boolean).map(name => ({id: DB.uid('c'), name, votes:0}));
  const polls = DB.get('polls');
  const poll = { id: DB.uid('p'), title, candidates, open: true, createdAt: Date.now() };
  polls.push(poll);
  DB.set('polls', polls);
  alert('Poll created');
  form.reset();
  renderAdminPollList();
  return true;
}

function togglePollOpen(pollId){
  const polls = DB.get('polls');
  const p = polls.find(x => x.id === pollId);
  if(!p) return;
  p.open = !p.open;
  DB.set('polls', polls);
  renderAdminPollList();
}

/* ====== Voting ====== */
function loadOpenPolls(containerSel){
  const polls = DB.get('polls') || [];
  const open = polls.filter(p => p.open);
  const container = document.querySelector(containerSel);
  if(!container) return;
  container.innerHTML = '';
  if(open.length === 0){
    container.innerHTML = `<div class="form-card"><p class="small">No open polls yet. Ask admin to create one.</p></div>`;
    return;
  }
  open.forEach(p => {
    const div = document.createElement('div');
    div.className = 'form-card';
    div.innerHTML = `
      <h4>${p.title}</h4>
      <form data-poll="${p.id}" onsubmit="return submitVote(this)">
        <div class="poll-list">
          ${p.candidates.map(c => `
            <label class="poll-item">
              <div>
                <input type="radio" name="candidate" value="${c.id}" required/>
                <strong>${c.name}</strong>
              </div>
              <div class="small">Votes: <span data-votes="${c.id}">${c.votes}</span></div>
            </label>
          `).join('')}
        </div>
        <div style="margin-top:.6rem;">
          <button class="btn-primary" type="submit">Cast Vote</button>
        </div>
      </form>
    `;
    container.appendChild(div);
  });
}

/* called from inline onsubmit */
function submitVote(form){
  const voter = JSON.parse(sessionStorage.getItem('voter') || 'null');
  if(!voter){ alert('Please login as voter first.'); window.location.href = 'voter-login.html'; return false; }
  const pollId = form.dataset.poll;
  const candidateId = form.querySelector('[name=candidate]:checked').value;
  // check if voter already voted on this poll
  const votes = DB.get('votes');
  if(votes.some(v => v.pollId === pollId && v.voterId === voter.id)){
    alert('You have already voted in this poll.');
    return false;
  }
  // save vote
  votes.push({pollId, voterId: voter.id, candidateId, timestamp: Date.now()});
  DB.set('votes', votes);
  // increment candidate votes in poll
  const polls = DB.get('polls');
  const poll = polls.find(p => p.id === pollId);
  const cand = poll.candidates.find(c => c.id === candidateId);
  cand.votes = (cand.votes || 0) + 1;
  DB.set('polls', polls);
  alert('Vote recorded — thank you!');
  // refresh UI numbers
  loadOpenPolls('[data-vote-area]');
  renderResults();
  return false;
}

/* ====== Results & Live simulation ====== */
function renderResults(){
  const polls = DB.get('polls') || [];
  const resultsArea = document.getElementById('results-area');
  if(!resultsArea) return;
  resultsArea.innerHTML = '';
  if(polls.length === 0){ resultsArea.innerHTML = `<p class="small">No polls created yet.</p>`; return;}
  polls.forEach(p => {
    const totalVotes = (p.candidates||[]).reduce((s,c)=>s+(c.votes||0),0);
    const card = document.createElement('div');
    card.className = 'form-card';
    card.innerHTML = `
      <h4>${p.title} ${p.open ? '<small style="color:green">(Open)</small>' : '<small style="color:#999">(Closed)</small>'}</h4>
      <div class="poll-list">
        ${p.candidates.map(c => {
          const pct = totalVotes ? Math.round((c.votes/totalVotes)*100) : 0;
          return `<div class="poll-item" style="align-items:center;">
                   <div>${c.name}</div>
                   <div style="min-width:120px; text-align:right;">
                     <div class="small">${c.votes} votes</div>
                     <div class="small">${pct}%</div>
                   </div>
                 </div>`;
        }).join('')}
      </div>
    `;
    resultsArea.appendChild(card);
  });
}

/* ====== Admin Dashboard render ====== */
function renderAdminPollList(){
  const polls = DB.get('polls') || [];
  const el = document.getElementById('admin-polls');
  if(!el) return;
  el.innerHTML = polls.map(p => `
    <div class="poll-item" style="display:flex; justify-content:space-between; align-items:center;">
      <div>
        <strong>${p.title}</strong><div class="small">Candidates: ${p.candidates.length}</div>
      </div>
      <div style="display:flex; gap:.6rem;">
        <button class="btn-ghost" onclick="togglePollOpen('${p.id}')">${p.open? 'Close' : 'Open'}</button>
        <button class="btn-ghost" onclick="deletePoll('${p.id}')">Delete</button>
      </div>
    </div>
  `).join('');
  renderAdminStats();
}

function deletePoll(pollId){
  if(!confirm('Delete this poll?')) return;
  let polls = DB.get('polls') || [];
  polls = polls.filter(p => p.id !== pollId);
  DB.set('polls', polls);
  // remove related votes
  let votes = DB.get('votes') || [];
  votes = votes.filter(v => v.pollId !== pollId);
  DB.set('votes', votes);
  renderAdminPollList();
  renderResults();
}

function renderAdminStats(){
  const voters = DB.get('voters') || [];
  const polls = DB.get('polls') || [];
  const votes = DB.get('votes') || [];
  const el = document.getElementById('admin-stats');
  if(!el) return;
  el.innerHTML = `
    <div class="form-card">
      <h4>Stats</h4>
      <div class="small">Total Voters: ${voters.length}</div>
      <div class="small">Total Polls: ${polls.length}</div>
      <div class="small">Total Votes Cast: ${votes.length}</div>
    </div>
  `;
}

/* ====== Simple live search for polls/candidates ====== */
function wireSearch(inputSel, resultsSel){
  const input = document.querySelector(inputSel);
  const results = document.querySelector(resultsSel);
  if(!input || !results) return;
  input.addEventListener('input', ()=>{
    const q = input.value.trim().toLowerCase();
    const polls = DB.get('polls') || [];
    const filtered = polls.filter(p => p.title.toLowerCase().includes(q) || p.candidates.some(c=>c.name.toLowerCase().includes(q)));
    results.innerHTML = filtered.length ? filtered.map(p=>`<div class="poll-item"><strong>${p.title}</strong><div class="small">${p.candidates.length} candidates</div></div>`).join('') : `<div class="small">No match</div>`;
  });
}

/* ====== Simple auth guard for admin pages ====== */
function ensureAdmin(){
  const admin = JSON.parse(sessionStorage.getItem('admin') || 'null');
  if(!admin){ window.location.href = 'admin-login.html'; }
}
function ensureVoter(){
  const voter = JSON.parse(sessionStorage.getItem('voter') || 'null');
  if(!voter){ window.location.href = 'voter-login.html'; }
}

/* ====== On load hooks for specific pages ====== */
window.addEventListener('DOMContentLoaded', ()=>{
  // index has no special code
  if(document.getElementById('register-form')){
    document.getElementById('register-form').addEventListener('submit', function(e){ e.preventDefault(); registerVoter(this); });
  }
  if(document.getElementById('login-form')){
    document.getElementById('login-form').addEventListener('submit', function(e){ e.preventDefault(); loginVoter(this); });
  }
  if(document.getElementById('admin-login-form')){
    document.getElementById('admin-login-form').addEventListener('submit', function(e){ e.preventDefault(); loginAdmin(this); });
  }
  if(document.getElementById('create-poll-form')){
    ensureAdmin();
    document.getElementById('create-poll-form').addEventListener('submit', function(e){ e.preventDefault(); createPoll(this); });
    renderAdminPollList();
  }
  if(document.querySelector('[data-vote-area]')){
    // voter vote page
    loadOpenPolls('[data-vote-area]');
  }
  if(document.getElementById('results-area')){
    renderResults();
  }
  if(document.getElementById('search-input')){
    wireSearch('#search-input', '#search-results');
  }
});
