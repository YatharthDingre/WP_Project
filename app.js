/* app.js
   QR ⇄ Link — final cleaned frontend logic
   - QR generation (qrcode.min.js)
   - QR decoding (jsQR.min.js)
   - History saved to localStorage
   - Contact form validation saved to localStorage
   - No external API calls, no shorten feature
*/

/* ---------- Constants & DOM references ---------- */
const HISTORY_KEY = 'qr_app_history_v1';

const urlInput = document.getElementById('urlInput');
const genBtn = document.getElementById('genBtn');
const downloadBtn = document.getElementById('downloadBtn');
const qrPreview = document.getElementById('qrPreview');
const qrDataSpan = document.getElementById('qrData');

const fileInput = document.getElementById('fileInput');
const decodeBtn = document.getElementById('decodeBtn');
const decodedText = document.getElementById('decodedText');
const hiddenCanvas = document.getElementById('hiddenCanvas');

const historyList = document.getElementById('historyList');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');

const contactForm = document.getElementById('contactForm');
const nameInput = document.getElementById('nameInput');
const emailInput = document.getElementById('emailInput');
const messageInput = document.getElementById('messageInput');
const formStatus = document.getElementById('formStatus');

let appHistory = [];        // in-memory list of history entries
let lastQRCodeImage = null; // data URL for the last generated QR (for download)

/* ---------- Initialization ---------- */
function init() {
  // Load history from localStorage
  try {
    const saved = localStorage.getItem(HISTORY_KEY);
    appHistory = saved ? JSON.parse(saved) : [];
  } catch (e) {
    console.warn('Error reading history from storage', e);
    appHistory = [];
  }
  renderHistory();

  // Wire event listeners
  genBtn.addEventListener('click', handleGenerateClick);
  downloadBtn.addEventListener('click', handleDownloadClick);

  // keep file input simple (change not required)
  fileInput.addEventListener('change', () => { /* intentionally left simple */ });
  decodeBtn.addEventListener('click', handleDecodeClick);

  clearHistoryBtn.addEventListener('click', () => {
    if (confirm('Clear all history?')) {
      appHistory = [];
      localStorage.removeItem(HISTORY_KEY);
      renderHistory();
    }
  });

  contactForm.addEventListener('submit', handleContactSubmit);
}

document.addEventListener('DOMContentLoaded', init);

/* ---------- QR Generation ---------- */
function handleGenerateClick() {
  const text = (urlInput.value || '').trim();
  if (!text) {
    alert('Enter a link or text to generate QR.');
    return;
  }
  renderQRCodeInPreview(text);
  saveHistoryEntry({ type: 'generated', text, createdAt: new Date().toISOString() });
}

function renderQRCodeInPreview(text) {
  // Clear preview and show text
  qrPreview.innerHTML = '';
  qrDataSpan.textContent = text;

  // Create QR using qrcode.min.js (local library)
  // This library will append an <img> or <canvas> node inside qrPreview
  new QRCode(qrPreview, {
    text: text,
    width: 180,
    height: 180,
    correctLevel: QRCode.CorrectLevel.M
  });

  // After a short delay, capture the generated image or canvas as a data URL for downloading
  setTimeout(() => {
    const img = qrPreview.querySelector('img');
    if (img && img.src) {
      lastQRCodeImage = img.src;
    } else {
      const canvas = qrPreview.querySelector('canvas');
      lastQRCodeImage = canvas ? canvas.toDataURL('image/png') : null;
    }
    downloadBtn.disabled = !lastQRCodeImage;
  }, 120);
}

function handleDownloadClick() {
  if (!lastQRCodeImage) return;
  const a = document.createElement('a');
  a.href = lastQRCodeImage;
  a.download = 'qrcode.png';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/* ---------- QR Decoding (image -> canvas -> jsQR) ---------- */
async function handleDecodeClick() {
  const file = fileInput.files && fileInput.files[0];
  if (!file) {
    alert('Select an image file with a QR code first.');
    return;
  }

  // Show temporary decoding state
  decodedText.textContent = 'Decoding...';

  try {
    // Load image object from file (this uses the existing helper)
    const img = await loadImageFromFile(file);

    // Decode via canvas + jsQR
    const resultText = decodeImageUsingCanvas(img);

    if (resultText) {
      // Clear existing content in display area
      decodedText.innerHTML = '';

      // If it looks like a URL, show as clickable link; otherwise normal text
      if (looksLikeURL(resultText)) {
        const a = document.createElement('a');
        a.href = resultText;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = resultText;
        decodedText.appendChild(a);
      } else {
        decodedText.textContent = resultText;
      }

      // Add a Copy button next to the decoded output
      const copyBtn = createCopyButton(resultText);
      copyBtn.style.marginLeft = '8px';
      decodedText.appendChild(copyBtn);

      // Save to history as before
      saveHistoryEntry({ type: 'decoded', text: resultText, createdAt: new Date().toISOString() });
    } else {
      decodedText.textContent = 'No QR found in image.';
    }
  } catch (err) {
    console.error('Decoding error:', err);
    decodedText.textContent = 'Error decoding image.';
  }
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Image load error'));
    };
    img.src = url;
  });
}

function decodeImageUsingCanvas(img) {
  const canvas = hiddenCanvas;
  const ctx = canvas.getContext('2d');

  // Resize large images to a reasonable maximum to avoid memory issues
  const maxDim = 1000;
  let drawW = img.width, drawH = img.height;
  if (img.width > maxDim || img.height > maxDim) {
    const ratio = Math.min(maxDim / img.width, maxDim / img.height);
    drawW = Math.round(img.width * ratio);
    drawH = Math.round(img.height * ratio);
  }

  canvas.width = drawW;
  canvas.height = drawH;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, drawW, drawH);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const code = jsQR(imageData.data, imageData.width, imageData.height);
  return (code && code.data) ? code.data : null;
}

/* ---------- History (localStorage) ---------- */
function saveHistoryEntry(entry) {
  entry.id = entry.id || ('id_' + Date.now());
  appHistory.unshift(entry); // newest first
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(appHistory));
  } catch (e) {
    console.warn('Failed to save history', e);
  }
  renderHistory();
}

function renderHistory() {
  historyList.innerHTML = '';
  if (!appHistory || appHistory.length === 0) {
    historyList.innerHTML = '<li class="small muted">No history yet.</li>';
    return;
  }

  // Use map to produce DOM nodes (demonstrates array usage)
  const nodes = appHistory.map(item => {
    const li = document.createElement('li');
    li.className = 'history-item';

    const meta = document.createElement('div');
    meta.className = 'history-meta';
    meta.innerHTML = `<strong class="badge">${escapeHtml(item.type)}</strong> ${escapeHtml(item.text)}<div class="muted small">${new Date(item.createdAt).toLocaleString()}</div>`;

    const actions = document.createElement('div');
    actions.className = 'history-actions';

    const regen = document.createElement('button');
    regen.className = 'btn btn-ghost';
    regen.textContent = 'Re-generate';
    regen.addEventListener('click', () => {
      renderQRCodeInPreview(item.text);
      saveHistoryEntry({ type: 'regenerated', text: item.text, createdAt: new Date().toISOString() });
    });

    const copyBtn = document.createElement('button');
    copyBtn.className = 'btn';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(item.text);
        alert('Copied!');
      } catch (e) {
        prompt('Copy this text manually:', item.text);
      }
    });

    const delBtn = document.createElement('button');
    delBtn.className = 'btn';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => {
      if (!confirm('Delete this history item?')) return;
      appHistory = appHistory.filter(h => h.id !== item.id);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(appHistory));
      renderHistory();
    });

    actions.appendChild(regen);
    actions.appendChild(copyBtn);
    actions.appendChild(delBtn);

    li.appendChild(meta);
    li.appendChild(actions);
    return li;
  });

  nodes.forEach(n => historyList.appendChild(n));
}

/* ---------- Contact form handling ---------- */
function isValidEmail(email) {
  return email.includes('@') && email.includes('.');
}

function handleContactSubmit(e) {
  e.preventDefault();

  const name = nameInput.value.trim();
  const emailInputValue = emailInput.value.trim();
  const msg = messageInput.value.trim();

  if (!name) {
    formStatus.textContent = 'Name is required.';
    formStatus.style.color = 'red';
    return;
  }

  if (!emailInputValue || !isValidEmail(emailInputValue)) {
    formStatus.textContent = 'Please enter a valid email.';
    formStatus.style.color = 'red';
    return;
  }

  if (!msg) {
    formStatus.textContent = 'Message cannot be empty.';
    formStatus.style.color = 'red';
    return;
  }

  formStatus.textContent = 'Form submitted successfully!';
  formStatus.style.color = 'green';

  const submission = { name, email: emailInputValue, msg, time: new Date().toISOString() };
  let submissions = JSON.parse(localStorage.getItem('form_submissions') || '[]');
  submissions.push(submission);
  localStorage.setItem('form_submissions', JSON.stringify(submissions));

  nameInput.value = '';
  emailInput.value = '';
  messageInput.value = '';
}

/* ---------- Utilities ---------- */
function escapeHtml(s) {
  if (!s) return '';
  return s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

// Utility: create a small Copy button that copies `text` to clipboard
function createCopyButton(text) {
  const btn = document.createElement('button');
  btn.className = 'btn';
  btn.textContent = 'Copy';
  btn.addEventListener('click', async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        alert('Copied to clipboard!');
      } else {
        // fallback
        prompt('Copy this text:', text);
      }
    } catch (err) {
      // fallback prompt
      prompt('Copy this text:', text);
    }
  });
  return btn;
}

// Utility: test whether a string looks like an http(s) URL
function looksLikeURL(s) {
  return /^https?:\/\/\S+$/i.test(s);
}
