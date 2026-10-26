(() => {
  'use strict';

  if (window.__BINGO_ACCOUNT_RECOVERY__) return;
  window.__BINGO_ACCOUNT_RECOVERY__ = true;

  const API_ROOT = 'http://localhost:5000/api/account-recovery';
  let refreshTimer = null;

  function ensureModal() {
    let modal = document.getElementById('bingo-account-recovery-modal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'bingo-account-recovery-modal';
    modal.hidden = true;
    modal.innerHTML = `
      <div class="bingo-account-recovery-backdrop" data-recovery-close></div>
      <section class="bingo-account-recovery-dialog" role="dialog" aria-modal="true" aria-labelledby="bingo-recovery-title">
        <button class="bingo-account-recovery-close" type="button" aria-label="Close" data-recovery-close>×</button>
        <p class="bingo-account-recovery-eyebrow">LOCAL ACCOUNT</p>
        <h2 id="bingo-recovery-title">Recover your sign-in</h2>
        <p class="bingo-account-recovery-copy">
          Your old password cannot be displayed, but you can replace it. Your balance, vouchers, reports, and game history stay with the same account.
        </p>

        <div id="bingo-recovery-loading" class="bingo-account-recovery-loading">Finding your local account…</div>

        <form id="bingo-account-recovery-form" hidden>
          <label for="bingo-recovery-username">Registered username</label>
          <input id="bingo-recovery-username" name="username" type="text" minlength="3" maxlength="40" autocomplete="username" required />
          <p class="bingo-account-recovery-hint">You may keep this name or replace it.</p>

          <label for="bingo-recovery-password">New password</label>
          <input id="bingo-recovery-password" name="password" type="password" minlength="6" maxlength="128" autocomplete="new-password" required />

          <label for="bingo-recovery-confirm">Confirm new password</label>
          <input id="bingo-recovery-confirm" name="confirmPassword" type="password" minlength="6" maxlength="128" autocomplete="new-password" required />

          <label class="bingo-account-recovery-confirmation">
            <input id="bingo-recovery-understand" type="checkbox" required />
            <span>I understand this replaces the current sign-in credentials.</span>
          </label>

          <p id="bingo-recovery-message" class="bingo-account-recovery-message" role="status"></p>
          <button id="bingo-recovery-submit" class="bingo-account-recovery-submit" type="submit">Save new credentials</button>
          <button class="bingo-account-recovery-cancel" type="button" data-recovery-close>Cancel</button>
        </form>
      </section>
    `;

    modal.addEventListener('click', (event) => {
      if (event.target.closest('[data-recovery-close]')) closeModal();
    });
    modal.querySelector('#bingo-account-recovery-form').addEventListener('submit', submitRecovery);
    document.body.appendChild(modal);
    return modal;
  }

  function setMessage(text, type = '') {
    const message = document.getElementById('bingo-recovery-message');
    if (!message) return;
    message.textContent = text;
    message.classList.toggle('is-success', type === 'success');
  }

  async function openModal() {
    const modal = ensureModal();
    const loading = modal.querySelector('#bingo-recovery-loading');
    const form = modal.querySelector('#bingo-account-recovery-form');

    modal.hidden = false;
    loading.hidden = false;
    loading.textContent = 'Finding your local account…';
    form.hidden = true;
    form.reset();
    setMessage('');

    try {
      const response = await fetch(`${API_ROOT}/status`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || 'Could not read the local account.');
      if (!result.accountFound) throw new Error('No registered local account was found.');

      modal.querySelector('#bingo-recovery-username').value = result.username || '';
      loading.hidden = true;
      form.hidden = false;
      modal.querySelector('#bingo-recovery-password').focus();
    } catch (error) {
      loading.textContent = error.message || 'Could not read the local account.';
    }
  }

  function closeModal() {
    const modal = document.getElementById('bingo-account-recovery-modal');
    if (modal) modal.hidden = true;
  }

  async function submitRecovery(event) {
    event.preventDefault();

    const username = document.getElementById('bingo-recovery-username').value.trim();
    const password = document.getElementById('bingo-recovery-password').value;
    const confirmPassword = document.getElementById('bingo-recovery-confirm').value;
    const understood = document.getElementById('bingo-recovery-understand').checked;
    const submitButton = document.getElementById('bingo-recovery-submit');

    setMessage('');
    if (password !== confirmPassword) {
      setMessage('Passwords do not match.');
      return;
    }
    if (!understood) {
      setMessage('Confirm that you understand the credentials will be replaced.');
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = 'Updating account…';

    try {
      const response = await fetch(`${API_ROOT}/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, confirmPassword })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || 'Could not update the local account.');

      setMessage(result.message, 'success');
      submitButton.textContent = 'Account recovered';
      if (result.token) localStorage.setItem('token', result.token);
      window.setTimeout(() => window.location.reload(), 900);
    } catch (error) {
      setMessage(error.message || 'Could not update the local account.');
      submitButton.disabled = false;
      submitButton.textContent = 'Save new credentials';
    }
  }

  function ensureRecoveryButton() {
    const username = document.getElementById('username');
    const password = document.getElementById('password');
    const form = username?.closest('form');
    const existing = document.getElementById('bingo-account-recovery-open');

    if (!username || !password || !form) {
      existing?.remove();
      return;
    }

    if (existing && form.contains(existing)) return;

    existing?.remove();
    const button = document.createElement('button');
    button.id = 'bingo-account-recovery-open';
    button.type = 'button';
    button.textContent = 'Forgot username or password?';
    button.addEventListener('click', openModal);
    form.appendChild(button);
  }

  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(ensureRecoveryButton, 30);
  }

  function init() {
    ensureModal();
    const observer = new MutationObserver(scheduleRefresh);
    observer.observe(document.getElementById('root') || document.body, {
      childList: true,
      subtree: true
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeModal();
    });
    scheduleRefresh();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
