import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.58.0/+esm';

const SUPABASE_URL = 'https://irvxqlrbbshxmrjlaeby.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_IEbLdHuNXEvdBG7mLG01aA_faZcJajb';
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

const $ = (id) => document.getElementById(id);
const isDashboard = location.pathname.endsWith('teacher-dashboard.html');

function message(id, text, isError = false) {
  const node = $(id);
  if (!node) return;
  node.textContent = text || '';
  node.style.color = isError ? '#a12b20' : '#9b4b11';
}
function safeText(value, fallback = 'Not specified') {
  return value === null || value === undefined || String(value).trim() === '' ? fallback : String(value);
}
function displaySubjects(value) {
  const raw = safeText(value, 'Not specified');
  if (raw.startsWith('[')) {
    try { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) return parsed.join(', '); } catch (_) {}
  }
  return raw;
}

if (!isDashboard) initLogin();
else initDashboard();

async function initLogin() {
  const { data: { session } } = await supabase.auth.getSession();
  if (session) { location.replace('teacher-dashboard.html'); return; }

  $('showLogin').addEventListener('click', () => switchTab('login'));
  $('showRegister').addEventListener('click', () => switchTab('register'));
  if (new URLSearchParams(location.search).get('register') === '1') switchTab('register');

  $('loginForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    message('authMessage', 'Signing in...');
    const { error } = await supabase.auth.signInWithPassword({
      email: $('loginEmail').value.trim(),
      password: $('loginPassword').value
    });
    if (error) { message('authMessage', error.message, true); return; }
    location.assign('teacher-dashboard.html');
  });

  $('registerForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = $('regName').value.trim();
    const phone = $('regPhone').value.trim();
    const email = $('regEmail').value.trim();
    const password = $('regPassword').value;
    if (phone.replace(/\D/g, '').length < 10) {
      message('authMessage', 'Please enter a valid mobile number.', true); return;
    }
    message('authMessage', 'Creating your account...');
    const { data, error } = await supabase.auth.signUp({
      email, password,
      options: {
        data: { full_name: name, whatsapp_number: phone },
        emailRedirectTo: `${window.location.origin}/teacher-login.html`
      }
    });
    if (error) {
      const text = String(error.message || '').toLowerCase();
      if (error.code === 'user_already_exists' || text.includes('already registered') || text.includes('already been registered') || text.includes('duplicate key')) {
        switchTab('login');
        message('authMessage', 'This email already has an account. Please use the Login tab. If you have not verified your email yet, open the confirmation link sent to your inbox first.', true);
      } else {
        message('authMessage', error.message || 'Account creation failed. Please try again.', true);
      }
      return;
    }
    if (data.session) {
      location.assign('teacher-dashboard.html');
    } else {
      message('authMessage', 'Account created. Please verify your email using the confirmation link, then log in to complete your teacher profile.');
    }
  });
}
function switchTab(tab) {
  const login = tab === 'login';
  $('loginForm').hidden = !login;
  $('registerForm').hidden = login;
  $('showLogin').classList.toggle('active', login);
  $('showRegister').classList.toggle('active', !login);
  message('authMessage', '');
}

const questions = [
  { key: 'age', prompt: 'How old are you? (Optional)', placeholder: 'e.g. 24', optional: true },
  { key: 'primary_area', prompt: 'Which area or locality do you live in? This will be your primary teaching area.', placeholder: 'e.g. Karol Bagh, Delhi' },
  { key: 'nearby_areas', prompt: 'Which nearby areas can you travel to? Separate localities with commas.', placeholder: 'e.g. Paharganj, Patel Nagar, Rajendra Place', array: true, optional: true },
  { key: 'qualification', prompt: 'What is your highest qualification?', placeholder: 'e.g. B.Ed, M.A. English, B.Sc.' },
  { key: 'experience_years', prompt: 'How many years of teaching experience do you have? Enter 0 if you are a fresher.', placeholder: 'e.g. 3' },
  { key: 'subjects', prompt: 'Which subjects can you teach? Separate subjects with commas.', placeholder: 'e.g. Mathematics, Science, English', array: true },
  { key: 'classes', prompt: 'Which classes can you teach? Separate classes with commas.', placeholder: 'e.g. Class 1, Class 2, Class 5, Class 8', array: true },
  { key: 'boards', prompt: 'Which boards or curricula can you teach? (Optional)', placeholder: 'e.g. CBSE, ICSE, State Board', array: true, optional: true },
  { key: 'teaching_modes', prompt: 'Which teaching modes do you offer? Enter Home Tuition, Online, or Both.', placeholder: 'e.g. Home Tuition, Online', array: true },
  { key: 'availability', prompt: 'What days and timings are you generally available?', placeholder: 'e.g. Monday to Saturday, after 4 PM', optional: true }
];

let currentUser = null;
let currentProfile = null;
let answers = {};
let questionIndex = 0;

let dashboardInitStarted = false;
async function initDashboard() {
  if (dashboardInitStarted) return;
  dashboardInitStarted = true;
  let session = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const result = await supabase.auth.getSession();
    session = result.data?.session || null;
    if (session) break;
    if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 350));
  }
  if (!session) {
    $('assistantPanel').hidden = false;
    $('opportunitiesPanel').hidden = true;
    $('chatForm').hidden = true;
    message('profileMessage', 'Your login session could not be restored. Please open Teacher Login and sign in again. Your existing account and saved data have not been deleted.', true);
    return;
  }
  currentUser = session.user;
  $('signedInEmail').textContent = currentUser.email || '';
  $('logoutButton').addEventListener('click', async () => {
    await supabase.auth.signOut();
    location.replace('teacher-login.html');
  });
  $('refreshLeads').addEventListener('click', loadLeads);
  $('editProfileButton').addEventListener('click', () => startAssistant(true));
  $('chatForm').addEventListener('submit', submitAnswer);

  const { data, error } = await supabase.from('teacher_portal_profiles').select('*').eq('user_id', currentUser.id).maybeSingle();
  if (error) { message('profileMessage', 'Could not load your profile: ' + error.message, true); return; }
  currentProfile = data;
  if (data) {
    $('assistantPanel').hidden = true;
    $('opportunitiesPanel').hidden = false;
    await loadLeads();
  } else {
    startAssistant(false);
  }
}

function addBubble(text, type) {
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble ' + type;
  bubble.textContent = text;
  $('chatMessages').appendChild(bubble);
  $('chatMessages').scrollTop = $('chatMessages').scrollHeight;
}
function startAssistant(editing) {
  answers = currentProfile ? { ...currentProfile } : {};
  questionIndex = 0;
  $('chatMessages').replaceChildren();
  $('assistantPanel').hidden = false;
  $('opportunitiesPanel').hidden = true;
  message('profileMessage', editing ? 'Update your answers and save the revised profile.' : 'Let’s create your teacher profile.');
  addBubble('Namaste ' + safeText(currentUser.user_metadata?.full_name, 'Teacher') + '! I am the SHIKSHAK profile assistant. I will ask a few short questions. Your answers are private.', 'bot');
  askQuestion();
}
function askQuestion() {
  if (questionIndex >= questions.length) { saveProfile(); return; }
  const q = questions[questionIndex];
  addBubble(q.prompt, 'bot');
  const input = $('chatAnswer');
  const old = answers[q.key];
  input.value = Array.isArray(old) ? old.join(', ') : (old ?? '');
  input.placeholder = q.placeholder;
  input.required = !q.optional;
  // Do not force-focus on mobile: repeatedly opening the keyboard can look like page flicker.
  if (window.matchMedia && window.matchMedia('(min-width: 768px)').matches) input.focus();
}
function parseAnswer(q, value) {
  if (q.array) return value.split(',').map(v => v.trim()).filter(Boolean);
  if (q.key === 'age' || q.key === 'experience_years') return value === '' ? null : Number(value);
  return value.trim();
}
async function submitAnswer(event) {
  event.preventDefault();
  const q = questions[questionIndex];
  const value = $('chatAnswer').value.trim();
  if (!value && !q.optional) { message('profileMessage', 'Please answer this question to continue.', true); return; }
  answers[q.key] = parseAnswer(q, value);
  if (value) addBubble(value, 'user');
  questionIndex++;
  $('chatAnswer').value = '';
  message('profileMessage', 'Saving your progress...');
  askQuestion();
}
async function saveProfile() {
  message('profileMessage', 'Saving your teacher profile...');
  const metadata = currentUser.user_metadata || {};
  const payload = {
    user_id: currentUser.id,
    full_name: safeText(metadata.full_name, currentProfile?.full_name || currentUser.email?.split('@')[0]),
    whatsapp_number: safeText(metadata.whatsapp_number, currentProfile?.whatsapp_number),
    email: currentUser.email,
    age: answers.age ?? null,
    primary_area: answers.primary_area,
    nearby_areas: answers.nearby_areas || [],
    qualification: answers.qualification,
    experience_years: answers.experience_years ?? null,
    subjects: answers.subjects || [],
    classes: answers.classes || [],
    boards: answers.boards || [],
    teaching_modes: answers.teaching_modes || [],
    availability: answers.availability || null,
    updated_at: new Date().toISOString()
  };
  const { error } = await supabase.from('teacher_portal_profiles').upsert(payload, { onConflict: 'user_id' });
  if (error) {
    message('profileMessage', 'Profile could not be saved: ' + error.message, true);
    addBubble('I could not save this profile yet. Please check your connection and try again.', 'bot');
    return;
  }
  currentProfile = payload;
  addBubble('Your teacher profile has been saved. I am now finding tuition enquiries that match your area, subjects and classes.', 'bot');
  $('assistantPanel').hidden = true;
  $('opportunitiesPanel').hidden = false;
  await loadLeads();
}
async function loadLeads() {
  message('leadStatus', 'Finding enquiries that match your profile...');
  $('leadList').replaceChildren();
  const { data, error } = await supabase.from('teacher_visible_leads').select('*').order('created_at', { ascending: false });
  if (error) {
    message('leadStatus', 'Unable to load matching enquiries: ' + error.message, true);
    return;
  }
  if (!data || data.length === 0) {
    message('leadStatus', 'No matching active enquiries at the moment. Your profile is saved. Check again later.');
    return;
  }
  message('leadStatus', data.length + ' matching opportunity/opportunities found.');
  data.forEach(lead => {
    const card = document.createElement('article');
    card.className = 'lead-card';
    const ref = document.createElement('div'); ref.className = 'lead-ref'; ref.textContent = safeText(lead.enquiry_ref);
    const title = document.createElement('h3'); title.textContent = safeText(lead.class, 'Tuition requirement');
    card.append(ref, title);
    const fields = [
      ['Location', lead.location], ['Subjects', displaySubjects(lead.subjects)], ['Duration', lead.duration],
      ['Days / week', lead.days_per_week], ['Timing', lead.timing], ['Fee', lead.fee],
      ['Teacher preference', lead.gender_preference],
      ['Mode', lead.mode]
    ];
    fields.forEach(([label, value]) => {
      if (value) {
        const p = document.createElement('p');
        p.textContent = label + ': ' + value;
        card.appendChild(p);
      }
    });
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'btn'; btn.textContent = 'I am interested – WhatsApp';
    btn.addEventListener('click', () => sendInterest(lead, btn));
    card.appendChild(btn);
    $('leadList').appendChild(card);
  });
}
async function sendInterest(lead, button) {
  const wa = window.open('about:blank', '_blank');
  button.disabled = true;
  button.textContent = 'Sending request...';
  const { error } = await supabase.from('teacher_interest_requests').insert({ user_id: currentUser.id, lead_id: lead.id });
  if (error && error.code !== '23505') {
    message('leadStatus', 'Could not record your interest: ' + error.message, true);
    button.disabled = false; button.textContent = 'I am interested – WhatsApp';
    if (wa) wa.close();
    return;
  }
  const msg = [
    'SHIKSHAK CONSULTANCY – Teacher Interest',
    'Enquiry: ' + safeText(lead.enquiry_ref),
    'Class: ' + safeText(lead.class),
    'Location: ' + safeText(lead.location),
    'Subjects: ' + displaySubjects(lead.subjects),
    'Teacher: ' + safeText(currentProfile?.full_name, 'Registered teacher'),
    'Teacher WhatsApp: ' + safeText(currentProfile?.whatsapp_number),
    'I am interested in this tuition requirement. Please guide me on the next step.'
  ].join('\n');
  const url = 'https://wa.me/917393811693?text=' + encodeURIComponent(msg);
  if (wa) wa.location.href = url; else location.href = url;
  button.textContent = 'Request sent to WhatsApp';
}
