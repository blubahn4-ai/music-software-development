// Deliberately sends only the visible feedback fields, never tool or file data.
const form = document.getElementById('feedback-form');
const fields = document.getElementById('feedback-fields');
const status = document.getElementById('feedback-status');
const button = document.getElementById('feedback-send');
const accessKey = form.dataset.accessKey;
const keyReady = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(accessKey);
let busy = false;
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!keyReady || busy) return;
  if (!form.reportValidity()) return;
  const email = form.elements.email.value.trim();
  const name = form.elements.name.value.trim();
  const message = form.elements.message.value.trim();
  if (form.elements.botcheck.checked || !email || email.length > 254 || name.length > 80 || !message || message.length > 1000) {
    status.textContent = 'Please enter a valid email and a short message.'; return;
  }
  busy = true; fields.disabled = true; status.textContent = 'Sending your message…';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch('https://api.web3forms.com/submit', {
      method: 'POST', headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
      credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal: controller.signal,
      body: JSON.stringify({ access_key: accessKey, subject: form.dataset.subject, email, name, message, botcheck: false })
    });
    const result = await response.json();
    if (!response.ok || result?.success !== true) throw new Error('not confirmed');
    form.reset(); status.textContent = 'Message submitted. Thank you for your feedback.';
  } catch {
    status.textContent = 'Sending was not confirmed. Your message is still here. Please wait and try again later.';
  } finally {
    clearTimeout(timeout); busy = false; fields.disabled = false; button.disabled = false;
  }
});
if (keyReady) { fields.disabled = false; status.textContent = 'Your message will be sent only when you choose Send message.'; }
