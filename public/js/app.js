const socket = io();

function playBeep(){
  try{
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = 880;
    o.connect(g); g.connect(ctx.destination);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);
    setTimeout(()=>{ try{ o.stop(); ctx.close(); }catch(e){} }, 1000);
  }catch(e){ console.warn('beep failed', e) }
}

async function fetchLanguages() {
  const res = await fetch('/config/languages.json');
  return res.json();
}

function el(id){return document.getElementById(id)}

async function init() {
  const cfg = await fetchLanguages();
  const countrySelect = el('countrySelect');
  const langSelect = el('langSelect');
  const alarmToggle = el('alarmToggle');

  // populate countries (derive from languages list)
  const countries = [...new Set(cfg.languages.map(l => l.country).filter(Boolean))];
  countries.unshift('IN');
  countries.forEach(c => {
    const o = document.createElement('option'); o.value = c; o.textContent = c; countrySelect.appendChild(o);
  });

  // populate languages
  cfg.languages.forEach(l => {
    const o = document.createElement('option'); o.value = l.code; o.textContent = l.name; langSelect.appendChild(o);
  });

  langSelect.addEventListener('change', async () => {
    const code = langSelect.value;
    localStorage.setItem('preferred_lang', code);
    await loadLocale(code);
    applyTranslations();
    renderLastSnapshot();
    if (window.__rerenderClinical) window.__rerenderClinical();
    if (window.__rerenderReports) window.__rerenderReports();
    if (window.__rerenderLogs) window.__rerenderLogs();
    if (window.__rerenderTranscripts) window.__rerenderTranscripts();
  });

  // alarm toggle persistence
  if (alarmToggle){
    const savedAlarm = localStorage.getItem('alarmEnabled') === '1';
    alarmToggle.checked = savedAlarm;
    alarmToggle.addEventListener('change', () => localStorage.setItem('alarmEnabled', alarmToggle.checked ? '1' : '0'));
  }

  // restore saved language
  const saved = localStorage.getItem('preferred_lang');
  if (saved) {
    langSelect.value = saved;
    await loadLocale(saved);
  } else {
    // default to English
    langSelect.value = langSelect.options[0].value;
    await loadLocale(langSelect.value);
  }
  applyTranslations();

  setupDashboardTabs();
  setupClinicalView();
  setupReportsView();
  setupLogsView();
  setupTranscriptsView();

  el('authBtn').addEventListener('click', async () => {
    const country = countrySelect.value; const id = el('idInput').value.trim();
    const res = await fetch('/api/auth', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({ country, id }) });
    const j = await res.json();
    alert(i18next.t('authenticated') + ': ' + JSON.stringify(j.profile));
  });

  // voice input
  el('voiceBtn').addEventListener('click', () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) return alert('Voice not supported');
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recog = new SpeechRecognition();
    recog.lang = 'en-US';
    recog.onresult = async e => {
      const transcript = e.results[0][0].transcript;
      // try to get geolocation, then call symptom-search
      let lat=null,lng=null;
      if (navigator.geolocation){
        try{
          const pos = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject));
          lat = pos.coords.latitude; lng = pos.coords.longitude;
        }catch(e){}
      }
      const res = await fetch('/api/symptom-search', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({ symptoms: transcript, lat, lng }) });
      if (res.ok){
        const j = await res.json();
        renderSearchResults(j.results || []);
      } else {
        alert('Failed to search symptoms');
      }
    };
    recog.start();
  });

  // Record audio and send to server for transcription
  el('recordServerBtn').addEventListener('click', async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return alert('Audio capture not supported');
    try{
      const st = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(st);
      const chunks = [];
      mr.ondataavailable = e => chunks.push(e.data);
      mr.onstop = async () => {
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const array = await blob.arrayBuffer();
        const b64 = btoa(String.fromCharCode(...new Uint8Array(array)));
        const token = localStorage.getItem('token');
        const headers = { 'content-type':'application/json' };
        if (token) headers['authorization'] = 'Bearer ' + token;
        const name = 'recording-' + Date.now() + '.webm';
        const statusEl = document.createElement('div'); statusEl.textContent = 'Transcribing...'; document.body.appendChild(statusEl);
        const res = await fetch('/api/transcribe', { method: 'POST', headers, body: JSON.stringify({ filename: name, dataBase64: b64, format: 'webm' }) });
        const j = await res.json();
        if (!res.ok) { statusEl.textContent = 'Transcription enqueue failed'; return; }
        const jobId = j.jobId;
        statusEl.textContent = 'Queued (job: '+jobId+')';

        // poll status
        const poll = setInterval(async ()=>{
          const sj = await fetch('/api/transcribe/'+encodeURIComponent(jobId), { headers: { 'authorization': 'Bearer '+(localStorage.getItem('token')||'') } });
          if (!sj.ok) { statusEl.textContent = 'Status check failed'; clearInterval(poll); return; }
          const sjj = await sj.json();
          const job = sjj.job;
          statusEl.textContent = 'Status: '+job.status;
          if (job.status === 'done'){
            clearInterval(poll);
            statusEl.textContent = 'Transcript: '+(job.transcript||'');
            // auto symptom search
            const latlng = await new Promise(resolve => {
              if (!navigator.geolocation) return resolve({});
              navigator.geolocation.getCurrentPosition(p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), ()=>resolve({}));
            });
            const searchRes = await fetch('/api/symptom-search', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({ symptoms: job.transcript, lat: latlng.lat, lng: latlng.lng }) });
            if (searchRes.ok){ const sr = await searchRes.json(); renderSearchResults(sr.results || []); }
          } else if (job.status === 'failed'){
            clearInterval(poll);
            statusEl.textContent = 'Transcription failed: '+(job.error||'');
          }
        }, 2000);
        
        // also listen for socket updates
        socket.on('transcribe_update', data => {
          if (data && data.id === jobId){
            statusEl.textContent = 'Status (evt): '+(data.status||JSON.stringify(data.progress||{}));
          }
        });
        
      };
      mr.start();
      alert('Recording... click OK to stop');
      setTimeout(()=>mr.stop(), 30_000); // safety stop in 30s
    }catch(e){ console.warn('record error', e); alert('Failed to record'); }
  });

  el('fileUpload').addEventListener('change', e => {
    const f = e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result; // data:...;base64,AAAA
      const base64 = dataUrl.split(',')[1];
      const token = localStorage.getItem('token');
      const headers = { 'content-type':'application/json' };
      if (token) headers['authorization'] = 'Bearer ' + token;
      const res = await fetch('/api/upload-report', { method: 'POST', headers, body: JSON.stringify({ filename: f.name, dataBase64: base64 }) });
      const j = await res.json();
      if (j.ok) alert('Uploaded report: ' + f.name);
      else if (j.error) alert('Upload failed: ' + j.error);
      else alert('Upload failed');
    };
    reader.readAsDataURL(f);
  });

function renderSearchResults(results){
  const container = el('searchResults');
  container.innerHTML = '';
  if (!results || !results.length) return container.textContent = 'No recommendations found.';
  results.forEach(r => {
    const c = r.center;
    const div = document.createElement('div'); div.className = 'center';
    const dist = r.distanceSq ? Math.sqrt(r.distanceSq).toFixed(3) : 'n/a';
    div.innerHTML = `<strong>${c.name}</strong><div>Doctors: ${c.doctors} • Beds: ${c.beds} • Score: ${r.score.toFixed(1)}</div><div>Distance est: ${dist}</div>`;
    container.appendChild(div);
  });
}

  el('ambBtn').addEventListener('click', async () => {
    if (!navigator.geolocation) return alert('Geolocation not supported');
    navigator.geolocation.getCurrentPosition(async pos => {
      const lat = pos.coords.latitude, lng = pos.coords.longitude;
      const res = await fetch('/api/request-ambulance', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({ lat, lng, symptoms: 'accident' }) });
      const j = await res.json();
      if (j.assigned) alert(i18next.t('ambulanceAssigned') + ': ' + j.assigned);
      else alert(j.error || i18next.t('ambulanceError'));
    }, err => alert('Location denied'))
  });

  // socket handlers
  socket.on('snapshot', data => {
    window._lastSnapshot = data;
    renderLastSnapshot();
  });

  socket.on('ambulance_request', data => {
    console.log('ambulance request for facility', data);
  });

  // join as facility if id supplied via prompt (demo)
}

async function loadLocale(code){
  try{
    // fetch requested locale
    const res = await fetch('/locales/' + code + '.json');
    if (!res.ok) return;
    const data = await res.json();
    // ensure English is available as a fallback so missing keys don't fall back to other loaded languages
    let enData = {};
    if (code !== 'en'){
      try{
        const er = await fetch('/locales/en.json');
        if (er.ok) enData = await er.json();
      }catch(e){}
    } else { enData = data }
    const resources = { [code]: { translation: data } };
    if (Object.keys(enData).length) resources['en'] = { translation: enData };
    i18next.init({ lng: code, resources, fallbackLng: 'en' }, () => {});
  }catch(e){console.warn('no locale', code)}
}

function renderLastSnapshot(){
  const container = el('centers'); container.innerHTML = '';
  const snap = window._lastSnapshot;
  if (!snap) return container.textContent = tr('noDataYet','No data yet');
  const centerNameKeys = { 'hc-1':'healthCentreA', 'hc-2':'healthCentreB', 'hc-3':'healthCentreC' };
  snap.centers.forEach(c => {
    const d = document.createElement('div'); d.className = 'center';
    const displayName = centerNameKeys[c.id] ? tr(centerNameKeys[c.id], c.name) : (c.name_translations && c.name_translations[i18next.language]) || c.name;
    const short = `<strong>${displayName}</strong><div>${i18next.t('medicine')}: ${c.medicine}</div><div>${i18next.t('beds')}: ${c.beds}</div><div>${i18next.t('doctors')}: ${c.doctors}</div><div>${i18next.t('patientsPerDay')}: ${c.patientsPerDay}</div>`;
    d.innerHTML = short;
    // shortage warning
    const daysLeft = c.doctors>0 ? Math.round(c.medicine / Math.max(1, Math.round(c.patientsPerDay*0.6))) : Infinity;
    if (daysLeft < 7) {
      const a = document.createElement('div');
      if (daysLeft < 3) {
        a.className = 'alert urgent';
        a.textContent = i18next.t('urgent') || 'URGENT';
        // play alarm if enabled
        try{ if (document.getElementById('alarmToggle') && document.getElementById('alarmToggle').checked) playBeep(); }catch(e){}
      } else {
        a.className = 'alert';
        a.textContent = `${i18next.t('shortage')} ~${daysLeft} ${i18next.t('days')}`;
      }
      d.appendChild(a);
    }
    container.appendChild(d);
  });
}

function applyTranslations(){
  try{
    el('title').textContent = i18next.t('title');
    el('nearbyTitle').textContent = i18next.t('nearby');
    const authLabel = el('authBtn')?.querySelector('span');
    if (authLabel) authLabel.textContent = i18next.t('authButton') || 'Authenticate';
    const voiceLabel = el('voiceBtn')?.querySelector('span');
    if (voiceLabel) voiceLabel.textContent = i18next.t('voiceButton') || 'Voice Report';
    el('fileUpload').setAttribute('aria-label', i18next.t('uploadPlaceholder') || 'Upload report');
    const ambLabel = el('ambBtn')?.querySelector('span');
    if (ambLabel) ambLabel.textContent = i18next.t('requestAmbulance') || 'Request Ambulance';
    // sidebar labels
    const navLabels = [
      ['navOverview','menuOverview','Overview'], ['navClinical','menuClinical','Clinical'],
      ['navReports','menuReports','Reports'], ['navLogs','menuLogs','Logs'],
      ['navTranscripts','menuTranscripts','Transcripts']
    ];
    navLabels.forEach(([id,key,fallback]) => {
      const label = el(id)?.querySelector('span');
      if (label) label.textContent = i18next.t(key) || fallback;
    });
    if (el('enableAlarmLabel')) el('enableAlarmLabel').textContent = i18next.t('enableAlarm') || 'Enable alarm';
    applyStaticTranslations();
  }catch(e){console.warn('applyTranslations', e)}
}

function tr(key, fallback){
  if (!key || !window.i18next) return fallback || key || '';
  const value = i18next.t(key);
  return value && value !== key ? value : (fallback || key);
}

function applyStaticTranslations(){
  if (!window.i18next) return;
  document.querySelectorAll('[data-i18n]').forEach(node => {
    const key = node.dataset.i18n;
    const value = i18next.t(key);
    if (value && value !== key) node.textContent = value;
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(node => {
    const key = node.dataset.i18nPlaceholder;
    const value = i18next.t(key);
    if (value && value !== key) node.placeholder = value;
  });
}

function refreshIcons(){ if (window.lucide) window.lucide.createIcons(); }

function setupDashboardTabs(){
  const links = document.querySelectorAll('aside.sidebar nav a');
  const sections = document.querySelectorAll('main section');
  const show = sectionName => {
    sections.forEach(section => section.style.display = 'none');
    const selected = document.getElementById('section-' + sectionName);
    if (selected) {
      selected.style.opacity = '0';
      selected.style.display = '';
      requestAnimationFrame(() => {
        selected.style.transition = 'opacity .18s ease';
        selected.style.opacity = '1';
      });
    }
    links.forEach(link => {
      const active = link.dataset.section === sectionName;
      link.classList.toggle('bg-white/15', active);
      link.classList.toggle('text-white', active);
      link.classList.toggle('font-semibold', active);
      link.classList.toggle('text-slate-300', !active);
      link.classList.toggle('font-medium', !active);
    });
  };
  links.forEach(link => link.addEventListener('click', event => {
    event.preventDefault();
    show(link.dataset.section);
  }));
  show('overview');
  refreshIcons();
}

const patients = [
  {name:'Aarav Mehta', id:'BRICS-1042', age:34, status:'Critical', ward:'ICU', vitals:'HR 122 • SpO₂ 91%'},
  {name:'Mei Lin', id:'BRICS-1088', age:67, status:'Stable', ward:'General', vitals:'HR 76 • SpO₂ 98%'},
  {name:'Rosa Silva', id:'BRICS-1121', age:51, status:'Recovering', ward:'Cardiology', vitals:'HR 84 • SpO₂ 96%'},
  {name:'Ivan Petrov', id:'BRICS-1194', age:29, status:'Stable', ward:'Emergency', vitals:'HR 72 • SpO₂ 99%'}
];

function setupClinicalView(){
  const list = el('patientList');
  const search = el('patientSearch');
  if (!list || !search) return;
  const render = () => {
    const q = search.value.toLowerCase();
    list.innerHTML = patients.filter(p => `${p.name} ${p.id} ${p.status} ${p.ward}`.toLowerCase().includes(q)).map(p => {
      const statusKey = p.status === 'Critical' ? 'critical' : p.status === 'Stable' ? 'stable' : 'recovering';
      const badge = p.status === 'Critical' ? 'bg-rose-100 text-rose-700' : p.status === 'Stable' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700';
      return `<button class="patient-row flex w-full items-center gap-3 py-3 text-left hover:bg-slate-50" data-name="${p.name}"><div class="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-blue-400 to-violet-500 font-bold text-white">${p.name.split(' ').map(x=>x[0]).join('')}</div><div class="min-w-0 flex-1"><div class="flex items-center gap-2"><span class="font-semibold text-slate-900">${p.name}</span><span class="rounded-full px-2 py-0.5 text-[11px] font-bold ${badge}">${tr(statusKey, p.status)}</span></div><p class="text-xs text-slate-500">${p.id} • ${p.age} yrs • ${p.ward}</p></div><p class="hidden text-xs text-slate-500 md:block">${p.vitals}</p></button>`;
    }).join('');
  };
  search.addEventListener('input', render);
  window.__rerenderClinical = render;
  render();
}

const reports = [
  {nameKey:'populationHealthSnapshot', regionKey:'bricsWide', typeKey:'populationReport', size:'2.4 MB', icon:'chart-no-axes-combined', regions:['all','india','brazil','china','russia','southafrica']},
  {nameKey:'indiaCapacityReview', regionKey:'india', typeKey:'capacityReport', size:'1.1 MB', icon:'hospital', regions:['all','india']},
  {nameKey:'brazilAmbulanceAnalysis', regionKey:'brazil', typeKey:'operationsReport', size:'840 KB', icon:'ambulance', regions:['all','brazil']}
];

function setupReportsView(){
  const cards = el('reportCards');
  const filter = el('reportFilter');
  if (!cards || !filter) return;
  const render = () => {
    cards.innerHTML = reports.filter(r => r.regions.includes(filter.value)).map(r => `
      <article class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div class="flex items-start gap-4"><div class="grid h-12 w-12 place-items-center rounded-xl bg-blue-50 text-blue-600"><i data-lucide="${r.icon}" class="h-6 w-6"></i></div><div class="min-w-0 flex-1"><p class="text-xs font-bold uppercase text-blue-600">${tr(r.regionKey,r.regionKey)}</p><h3 class="mt-1 font-bold text-slate-900">${tr(r.nameKey,r.nameKey)}</h3><p class="mt-1 text-xs text-slate-500">${tr(r.typeKey,r.typeKey)} • ${r.size}</p></div></div>
        <button class="report-download mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-700" data-name="${tr(r.nameKey,r.nameKey)}"><i data-lucide="download" class="h-4 w-4"></i> ${tr('downloadReportText','Download report')}</button>
      </article>`).join('');
    cards.querySelectorAll('.report-download').forEach(button => button.addEventListener('click', () => {
      const blob = new Blob([`BRICS Health Digital Twin\n${button.dataset.name}\nGenerated: ${new Date().toISOString()}`], {type:'text/plain'});
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href=url; link.download=button.dataset.name.replace(/[^a-z0-9]+/gi,'-').toLowerCase()+'.txt'; link.click(); URL.revokeObjectURL(url);
    }));
    refreshIcons();
  };
  filter.addEventListener('change', render);
  window.__rerenderReports = render;
  render();
}

const activityLogs = [
  {time:new Date(Date.now()-8*60000).toLocaleTimeString(), type:'Info', eventKey:'snapshotSynchronized', detailsKey:'facilityTelemetryUpdated'},
  {time:new Date(Date.now()-14*60000).toLocaleTimeString(), type:'Dispatch', eventKey:'ambulanceDispatched', detailsKey:'ambulanceAssignedDetails'},
  {time:new Date(Date.now()-21*60000).toLocaleTimeString(), type:'Alert', eventKey:'icuCapacityWarning', detailsKey:'occupancyWarning'}
];

function setupLogsView(){
  const table = el('logsContent');
  const search = el('logSearch');
  const filter = el('logFilter');
  if (!table || !search || !filter) return;
  const render = () => {
    const q = search.value.toLowerCase();
    table.innerHTML = activityLogs.filter(l => (filter.value === 'all' || l.type === filter.value) && `${tr(l.eventKey,l.event||'')} ${tr(l.detailsKey,l.details||'')} ${l.type}`.toLowerCase().includes(q)).map(l => {
      const cls = l.type === 'Alert' ? 'bg-rose-100 text-rose-700' : l.type === 'Dispatch' ? 'bg-violet-100 text-violet-700' : 'bg-blue-100 text-blue-700';
      const typeKey = l.type.toLowerCase();
      return `<tr><td class="py-3 pr-4 text-slate-500 whitespace-nowrap">${l.time}</td><td class="py-3 pr-4 font-semibold text-slate-900">${tr(l.eventKey,l.event||l.eventKey)}</td><td class="py-3 pr-4"><span class="rounded-full px-2.5 py-1 text-xs font-bold ${cls}">${tr(typeKey,l.type)}</span></td><td class="py-3 text-slate-500">${tr(l.detailsKey,l.details||l.detailsKey)}</td></tr>`;
    }) .join('') || `<tr><td colspan="4" class="py-8 text-center text-slate-400">${tr('noMatchingActivity','No matching activity')}</td></tr>`;
  };
  search.addEventListener('input', render);
  filter.addEventListener('change', render);
  window.__rerenderLogs = render;
  render();
  socket.on('ambulance_request', data => {
    activityLogs.unshift({time:new Date().toLocaleTimeString(), type:'Dispatch', eventKey:'ambulanceRequestReceived', details:data?.centerName ? `${tr('facilityPrefix','Facility')}: ${data.centerName}` : tr('emergencyLocationReceived','Emergency location received')});
    render();
  });
  socket.on('snapshot', () => {
    activityLogs.unshift({time:new Date().toLocaleTimeString(), type:'Info', eventKey:'liveSnapshotReceived', detailsKey:'healthTelemetrySynchronized'});
    render();
  });
}

const transcripts = [
  {id:'emergency', typeKey:'emergency', titleKey:'emergencyCallEn', languageKey:'english', metaKey:'dispatchMeta', speakers:[
    {speakerKey:'caller', textKey:'callerText'},
    {speakerKey:'dispatcher', textKey:'dispatcherText'},
    {speakerKey:'caller', textKey:'callerText2'}
  ]},
  {id:'consultation', typeKey:'consultation', titleKey:'doctorConsultationHi', languageKey:'hindi', metaKey:'telehealthMeta', speakers:[
    {speakerKey:'doctor', textKey:'doctorText1'},
    {speakerKey:'patient', textKey:'patientTextHindi'},
    {speakerKey:'doctor', textKey:'doctorText2'}
  ]}
];

function setupTranscriptsView(){
  const list = el('transcriptList');
  const content = el('transcriptsContent');
  const search = el('transcriptSearch');
  const filter = el('transcriptFilter');
  if (!list || !content || !search || !filter) return;
  let activeTranscriptId = 'emergency';
  const show = transcript => {
    activeTranscriptId = transcript.id;
    content.innerHTML = `<div class="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4"><div><h3 class="text-lg font-bold text-slate-900">${tr(transcript.titleKey,transcript.titleKey)}</h3><p class="mt-1 text-xs text-slate-500">${tr(transcript.metaKey,transcript.metaKey)}</p></div><span class="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">${tr(transcript.languageKey,transcript.languageKey)}</span></div><div class="mt-5 space-y-4">${transcript.speakers.map((s,i)=>`<div class="flex gap-3 ${i%2?'justify-end':''}"><div class="${i%2?'bg-violet-50':'bg-slate-50'} max-w-[82%] rounded-2xl p-4"><p class="text-xs font-bold ${i%2?'text-violet-700':'text-teal-700'}">${tr(s.speakerKey,s.speakerKey)}</p><p class="mt-1 text-sm leading-relaxed text-slate-700">${tr(s.textKey,s.textKey)}</p></div></div>`).join('')}</div>`;
  };
  const render = () => {
    const q = search.value.toLowerCase();
    const matches = transcripts.filter(t => (filter.value === 'all' || t.typeKey === filter.value.toLowerCase()) && `${tr(t.titleKey,t.titleKey)} ${tr(t.languageKey,t.languageKey)} ${t.speakers.map(s=>tr(s.textKey,s.textKey)).join(' ')}`.toLowerCase().includes(q));
    list.innerHTML = matches.map(t => `<button class="transcript-choice w-full rounded-xl border border-slate-200 p-3 text-left hover:border-blue-300 hover:bg-blue-50" data-id="${t.id}"><p class="text-xs font-bold text-blue-600">${tr(t.typeKey,t.typeKey)}</p><p class="mt-1 text-sm font-semibold text-slate-900">${tr(t.titleKey,t.titleKey)}</p><p class="mt-1 text-xs text-slate-500">${tr(t.languageKey,t.languageKey)} • ${tr(t.metaKey,t.metaKey)}</p></button>`).join('') || `<p class="text-sm text-slate-400">${tr('noTranscriptsFound','No transcripts found')}</p>`;
    list.querySelectorAll('.transcript-choice').forEach(button => button.addEventListener('click', () => show(transcripts.find(t => t.id === button.dataset.id))));
  };
  search.addEventListener('input', render);
  filter.addEventListener('change', render);
  window.__rerenderTranscripts = () => { render(); show(transcripts.find(t => t.id === activeTranscriptId) || transcripts[0]); };
  render();
  show(transcripts[0]);
}

init();
