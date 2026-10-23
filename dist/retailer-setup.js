(() => {
  'use strict';

  const API_ROOT = 'http://localhost:5000/api/retailer-setup';
  const gate = document.getElementById('retailer-setup-gate');
  const loading = document.getElementById('retailer-setup-loading');
  const loadingText = document.getElementById('retailer-setup-loading-text');
  const retryButton = document.getElementById('retailer-setup-retry');
  const form = document.getElementById('retailer-setup-form');
  const message = document.getElementById('retailer-setup-message');
  const submitButton = document.getElementById('retailer-setup-submit');

  if (!gate || !loading || !form) return;

  const wait = (milliseconds) => new Promise((resolve) => {
    window.setTimeout(resolve, milliseconds);
  });

  const removeGate = () => {
    gate.remove();
  };

  const showSetupForm = () => {
    loading.hidden = true;
    form.hidden = false;
    document.getElementById('retailer-setup-name').focus();
  };

  const showStartupError = () => {
    loadingText.textContent = 'The local service did not start. Check the app and try again.';
    retryButton.hidden = false;
  };

  const checkSetupStatus = async () => {
    retryButton.hidden = true;
    loadingText.textContent = 'Preparing local account setup...';

    for (let attempt = 0; attempt < 40; attempt += 1) {
      try {
        const response = await fetch(`${API_ROOT}/status`, { cache: 'no-store' });
        if (!response.ok) throw new Error(`Setup status failed: ${response.status}`);

        const status = await response.json();
        if (status.registrationRequired) {
          showSetupForm();
        } else {
          removeGate();
        }
        return;
      } catch (error) {
        if (attempt === 39) {
          console.error('Retailer setup status failed:', error);
          showStartupError();
          return;
        }
        await wait(250);
      }
    }
  };

  retryButton.addEventListener('click', checkSetupStatus);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const username = document.getElementById('retailer-setup-name').value.trim();
    const password = document.getElementById('retailer-setup-password').value;
    const confirmPassword = document.getElementById('retailer-setup-confirm').value;

    message.classList.remove('is-success');
    if (password !== confirmPassword) {
      message.textContent = 'Passwords do not match.';
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = 'Creating account...';
    message.textContent = '';

    try {
      const response = await fetch(`${API_ROOT}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, confirmPassword })
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.message || 'Account creation failed.');
      }

      message.classList.add('is-success');
      message.textContent = result.message;
      submitButton.textContent = 'Account created';
      if (result.token) {
        localStorage.setItem('token', result.token);
        window.setTimeout(() => window.location.reload(), 800);
      } else {
        window.setTimeout(removeGate, 1200);
      }
    } catch (error) {
      message.textContent = error.message || 'Account creation failed.';
      submitButton.disabled = false;
      submitButton.textContent = 'Create account';
    }
  });

  checkSetupStatus();
})();
