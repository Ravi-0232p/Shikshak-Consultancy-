import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.58.0/+esm';

const SUPABASE_URL = 'https://irvxqlrbbshxmrjlaeby.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_IEbLdHuNXEvdBG7mLG01aA_faZcJajb';
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

const $ = (id) => document.getElementById(id);
const isDashboard = /(?:^|\/)teacher-dashboard(?:\.html)?\/?$/.test(location.pathname);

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
  { key: 'full_name', prompt: 'What is your full name?', placeholder: 'Enter your full name', type: 'text' },
  { key: 'whatsapp_number', prompt: 'What is your WhatsApp number?', placeholder: 'Enter your 10-digit WhatsApp number', type: 'tel' },
  { key: 'primary_area', prompt: 'What is your current location in Delhi?', placeholder: 'e.g. Dwarka, Rohini, Uttam Nagar' },
  { key: 'age', prompt: 'What is your age?', placeholder: 'Enter your age', type: 'number' },
  { key: 'contact_email', prompt: 'What is your email ID? (Optional — leave blank to use your login email)', placeholder: 'name@example.com', type: 'email', optional: true },
  { key: 'qualification', prompt: 'What is your highest qualification?', placeholder: 'e.g. B.A., B.Ed., M.Sc.' },
  { key: 'experience_years', prompt: 'How many years of teaching experience do you have? (Optional)', placeholder: 'e.g. 2 or 0 for fresher', type: 'number', optional: true },
  { key: 'subjects_classes', prompt: 'Which subjects and classes can you teach? Please mention both. Example: Mathematics (Classes 6–10), English (Classes 1–8).', placeholder: 'Subjects with classes you can teach', optional: true },
  { key: 'photo_paths', prompt: 'Upload 2–3 clear, recent photographs. Accepted formats: JPG, PNG or WEBP; maximum 5 MB each.', type: 'file', photos: true }
];

let currentUser = null;
let currentProfile = null;
let answers = {};
let questionIndex = 0;
let chatSubmitting = false;
let typingTimer = null;

let dashboardInitStarted = false;
async function initDashboard() {
  if (dashboardInitStarted) return;
  dashboardInitStarted = true;
  const panel = $('assistantPanel');
  const form = $('chatForm');
  const opportunities = $('opportunitiesPanel');
  try {
    let session = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const result = await supabase.auth.getSession();
      session = result.data?.session || null;
      if (session) break;
      if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 350));
    }
    if (!session) {
      panel.hidden = false;
      opportunities.hidden = true;
      form.hidden = true;
      message('profileMessage', 'Your login session could not be restored. Please open Teacher Login and sign in again. Your saved data has not been deleted.', true);
      addBubble('Please sign in again to start or update your teacher profile.', 'bot');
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
    const sendButton = $('chatSendButton');
    // Assign DOM0 handlers as a direct, mobile-friendly fallback for the round Send control.
    sendButton.onclick = handleChatSubmit;
    form.onsubmit = handleChatSubmit;
    $('chatAnswer').onkeydown = (event) => {
      if (event.key === 'Enter' && !event.shiftKey && $('chatAnswer').type !== 'file') {
        event.preventDefault();
        handleChatSubmit(event);
      }
    };

    panel.hidden = false;
    opportunities.hidden = true;
    addBubble('Loading your teacher profile...', 'bot');
    const { data, error } = await supabase.from('teacher_portal_profiles').select('*').eq('user_id', currentUser.id).maybeSingle();
    if (error) {
      $('chatMessages').replaceChildren();
      message('profileMessage', 'Could not load your profile: ' + error.message, true);
      addBubble('Your profile could not be loaded. Please refresh once or contact SHIKSHAK support.', 'bot');
      return;
    }
    currentProfile = data;
    startAssistant(!!data);
  } catch (error) {
    panel.hidden = false;
    opportunities.hidden = true;
    form.hidden = false;
    message('profileMessage', 'The profile assistant could not start: ' + (error?.message || 'Unknown error'), true);
    addBubble('The profile assistant encountered an error. Your account and saved information are safe. Please refresh the page.', 'bot');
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
  if (currentProfile?.subjects_classes) answers.subjects_classes = currentProfile.subjects_classes;
  questionIndex = 0;
  $('chatMessages').replaceChildren();
  $('assistantPanel').hidden = false;
  $('opportunitiesPanel').hidden = true;
  message('profileMessage', editing ? 'Update your answers and save the revised profile.' : 'Let’s create your teacher profile.');
  addBubble('Namaste ' + safeText(currentUser.user_metadata?.full_name, 'Teacher') + '! I am the SHIKSHAK profile assistant. I will collect the same details as the tutor registration form, one question at a time.', 'bot');
  askQuestion();
}
function addTypingBubble() {
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble bot typing-bubble';
  bubble.setAttribute('aria-label', 'SHIKSHAK is typing');
  bubble.textContent = '•••';
  $('chatMessages').appendChild(bubble);
  $('chatMessages').scrollTop = $('chatMessages').scrollHeight;
  return bubble;
}
function askQuestion() {
  if (typingTimer) clearTimeout(typingTimer);
  if (questionIndex >= questions.length) {
    saveProfile().catch(error => message('profileMessage', 'Could not save your profile: ' + (error?.message || 'Please try again.'), true));
    return;
  }
  const q = questions[questionIndex];
  const input = $('chatAnswer');
  const sendButton = $('chatSendButton');
  input.disabled = true;
  if (sendButton) sendButton.disabled = true;
  const typing = addTypingBubble();
  typingTimer = window.setTimeout(() => {
    typing.remove();
    addBubble(q.prompt, 'bot');
    input.type = q.type || 'text';
    input.multiple = !!q.photos;
    input.accept = q.photos ? 'image/jpeg,image/png,image/webp' : '';
    input.value = '';
    if (!q.photos) {
      const old = answers[q.key];
      input.value = old === null || old === undefined ? '' : String(old);
    }
    input.placeholder = q.placeholder || 'Type your answer...';
    input.required = false;
    input.disabled = false;
    if (sendButton) sendButton.disabled = false;
    if (q.photos && Array.isArray(answers.photo_paths) && answers.photo_paths.length >= 2) {
      message('profileMessage', 'You already have ' + answers.photo_paths.length + ' saved photo(s). Choose 2–3 new photos to replace them, or leave the selection empty to keep the existing photos.');
    } else {
      message('profileMessage', '');
    }
    if (window.matchMedia && window.matchMedia('(min-width: 768px)').matches) input.focus();
  }, 550);
}
async function handleChatSubmit(event) {
  event.preventDefault();
  if (chatSubmitting) return;
  chatSubmitting = true;
  const input = $('chatAnswer');
  const button = $('chatSendButton');
  if (button) button.disabled = true;
  try {
    await submitAnswer(event);
  } catch (error) {
    if (input) input.disabled = false;
    message('profileMessage', 'Message could not be sent: ' + (error?.message || 'Please check your connection and try again.'), true);
    addBubble('Sorry, your answer was not sent. Please try again.', 'bot');
  } finally {
    chatSubmitting = false;
    if (button) button.disabled = !!input?.disabled;
  }
}
function parseAnswer(q, value) {
  if (q.key === 'age' || q.key === 'experience_years') return value === '' ? null : Number(value);
  return value.trim();
}
async function submitAnswer(event) {
  event.preventDefault();
  const q = questions[questionIndex];
  const input = $('chatAnswer');
  if (q.photos) {
    const files = Array.from(input.files || []);
    const existing = Array.isArray(answers.photo_paths) ? answers.photo_paths : [];
    if (files.length === 0 && existing.length >= 2 && existing.length <= 3) {
      addBubble('Keeping my existing ' + existing.length + ' photograph(s).', 'user');
    } else {
      if (files.length < 2 || files.length > 3) {
        message('profileMessage', 'Please select exactly 2 or 3 clear, recent photographs.', true);
        return;
      }
      if (files.some(file => !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)) {
        message('profileMessage', 'Each photo must be JPG, PNG or WEBP and no larger than 5 MB.', true);
        return;
      }
      input.disabled = true;
      message('profileMessage', 'Uploading your photographs securely...');
      const paths = [];
      for (const file of files) {
        const extension = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
        const path = currentUser.id + '/' + crypto.randomUUID() + '.' + extension;
        const { error } = await supabase.storage.from('teacher-profile-photos').upload(path, file, {
          cacheControl: '3600', upsert: false, contentType: file.type
        });
        if (error) {
          input.disabled = false;
          message('profileMessage', 'Photo upload failed: ' + error.message + '. Please try again.', true);
          return;
        }
        paths.push(path);
      }
      answers.photo_paths = paths;
      addBubble('Uploaded ' + paths.length + ' photograph(s).', 'user');
    }
  } else {
    const value = input.value.trim();
    if (!value && !q.optional) {
      message('profileMessage', 'This question is required. Please enter an answer.', true);
      return;
    }
    if (q.key === 'whatsapp_number' && value.replace(/\D/g, '').length < 10) {
      message('profileMessage', 'Please enter a valid WhatsApp number with at least 10 digits.', true);
      return;
    }
    if (q.key === 'age' && (!Number.isInteger(Number(value)) || Number(value) < 1 || Number(value) > 100)) {
      message('profileMessage', 'Please enter a valid age between 1 and 100.', true);
      return;
    }
    if (q.key === 'experience_years' && value !== '' && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
      message('profileMessage', 'Please enter a valid number of experience years, or leave it blank.', true);
      return;
    }
    answers[q.key] = parseAnswer(q, value);
    if (value) addBubble(value, 'user');
  }
  questionIndex++;
  input.value = '';
  message('profileMessage', 'Answer received. Moving to the next question...');
  askQuestion();
}
async function saveProfile() {
  const photos = Array.isArray(answers.photo_paths) ? answers.photo_paths : [];
  if (photos.length < 2 || photos.length > 3) {
    questionIndex = questions.findIndex(q => q.photos);
    message('profileMessage', 'Please upload 2–3 clear, recent photographs before saving your profile.', true);
    askQuestion();
    return;
  }
  message('profileMessage', 'Saving your teacher profile...');
  const metadata = currentUser.user_metadata || {};
  const fullName = safeText(answers.full_name, metadata.full_name || currentProfile?.full_name);
  const whatsapp = safeText(answers.whatsapp_number, metadata.whatsapp_number || currentProfile?.whatsapp_number);
  const contactEmail = safeText(answers.contact_email, currentProfile?.email || currentUser.email);
  const combined = safeText(answers.subjects_classes, currentProfile?.subjects_classes || '');
  const subjectList = combined ? combined.split(/[;,]/).map(v => v.trim()).filter(Boolean) : (currentProfile?.subjects || []);
  const classMatches = combined.match(/\b(?:class|classes|cls\.?)\s*\d{1,2}\b|\b(?:nursery|lkg|ukg|kg)\b/gi) || [];
  const classList = [...new Set(classMatches.map(v => v.replace(/^classes?\s*/i, 'Class ').replace(/^cls\.?\s*/i, 'Class ')))];
  const payload = {
    user_id: currentUser.id,
    full_name: fullName,
    whatsapp_number: whatsapp,
    email: contactEmail,
    age: answers.age ?? currentProfile?.age ?? null,
    primary_area: safeText(answers.primary_area, currentProfile?.primary_area),
    nearby_areas: currentProfile?.nearby_areas || [],
    qualification: safeText(answers.qualification, currentProfile?.qualification),
    experience_years: answers.experience_years ?? currentProfile?.experience_years ?? null,
    subjects_classes: combined || null,
    subjects: subjectList,
    classes: classList.length ? classList : (currentProfile?.classes || []),
    boards: currentProfile?.boards || [],
    teaching_modes: currentProfile?.teaching_modes || [],
    availability: currentProfile?.availability || null,
    photo_paths: photos,
    updated_at: new Date().toISOString()
  };
  if (!payload.full_name || !payload.whatsapp_number || !payload.primary_area || !payload.qualification) {
    message('profileMessage', 'Some required details are missing. Please update your profile and try again.', true);
    return;
  }
  const { error } = await supabase.from('teacher_portal_profiles').upsert(payload, { onConflict: 'user_id' });
  if (error) {
    message('profileMessage', 'Profile could not be saved: ' + error.message, true);
    addBubble('I could not save this profile yet. Your answers are still on this screen. Please try again.', 'bot');
    return;
  }
  await supabase.auth.updateUser({ data: { full_name: fullName, whatsapp_number: whatsapp } });
  currentProfile = payload;
  addBubble('Your teacher profile and photographs have been saved securely. I am now finding tuition enquiries that match your area, subjects and classes.', 'bot');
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
