const $ = (id) => document.getElementById(id);

let mobileRoomStatus = null;
let privateNetworkStatus = null;
let privateNetworkPoll = null;
let qrInstance = null;
let qrLastUrl = null;

function renderDevices(status) {
  const box = $('mobileRoomDevicesBox');
  const container = $('mobileRoomDevices');
  if (!box || !container) return;

  const mode = status?.mode === 'open' ? 'open' : 'approval';
  box.classList.toggle('hidden', !status?.running);

  const note = $('mobileRoomDevicesNote');
  if (note) {
    note.textContent = mode === 'open'
      ? 'Open access · connected devices'
      : 'Approval required · allow or deny devices';
  }

  container.innerHTML = '';

  const clients = (status?.clients || []).filter((client) =>
    mode !== 'open' || (client.connected && client.approved && !client.denied)
  );
  if (clients.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'device-empty';
    empty.textContent = mode === 'open'
      ? 'No player devices are connected yet. Share the room link or QR code to let players join.'
      : 'No player devices have joined yet. New devices will appear here for approval.';
    container.appendChild(empty);
    return;
  }

  clients.forEach((client) => {
    const row = document.createElement('div');
    row.className = 'device-row';

    const info = document.createElement('div');
    info.className = 'device-info';

    const name = document.createElement('div');
    name.className = 'device-name';
    name.textContent = client.name || 'Player';

    const meta = document.createElement('div');
    meta.className = 'device-meta';
    const count = Number(client.selectedCartelaCount) || 0;
    const cartelaLabel = `${count} cartela${count === 1 ? '' : 's'} selected`;
    meta.textContent = mode === 'open'
      ? `Connected · ${cartelaLabel}`
      : `${client.connected ? 'Connected' : 'Offline'} · ${client.denied ? 'Denied' : client.approved ? 'Approved' : 'Waiting'} · ${cartelaLabel}`;
    info.append(name, meta);

    const actions = document.createElement('div');
    actions.className = 'device-actions';

    if (mode === 'approval' && (!client.approved || client.denied)) {
      const approve = document.createElement('button');
      approve.type = 'button';
      approve.className = 'device-action device-allow';
      approve.textContent = 'Allow';
      approve.addEventListener('click', async () => {
        renderStatus(await window.electronAPI.mobileRoomApproveDevice(client.id));
      });
      actions.appendChild(approve);
    }

    if (mode === 'approval' && !client.denied) {
      const deny = document.createElement('button');
      deny.type = 'button';
      deny.className = 'device-action device-deny';
      deny.textContent = 'Deny';
      deny.addEventListener('click', async () => {
        renderStatus(await window.electronAPI.mobileRoomDenyDevice(client.id));
      });
      actions.appendChild(deny);
    }

    row.append(info, actions);
    container.appendChild(row);
  });
}

function closeJoinQr() {
  $('mobileRoomQrModal')?.classList.add('hidden');
}

function renderJoinQr(force = false) {
  const modal = $('mobileRoomQrModal');
  const target = $('mobileRoomQrCode');
  const address = String(
    mobileRoomStatus?.connectUrl ||
    mobileRoomStatus?.url ||
    $('mobileRoomUrl')?.value ||
    ''
  ).trim();

  if (!modal || !target) {
    return;
  }

  if (!mobileRoomStatus?.running || !address) {
    target.innerHTML =
      '<div class="qr-error">Start the Local Room before showing its QR code.</div>';
    qrLastUrl = null;
    qrInstance = null;
    return;
  }

  if ($('mobileRoomQrRoom')) {
    $('mobileRoomQrRoom').textContent =
      mobileRoomStatus.roomCode || '—';
  }

  if ($('mobileRoomQrCartela')) {
    $('mobileRoomQrCartela').textContent =
      mobileRoomStatus.cartelaLabel ||
      mobileRoomStatus.cartelaType ||
      'Cartela';
  }

  if ($('mobileRoomQrAddress')) {
    $('mobileRoomQrAddress').textContent = address;
  }

  if (!force && qrInstance && qrLastUrl === address) {
    return;
  }

  target.innerHTML = '';
  qrInstance = null;
  qrLastUrl = address;

  if (typeof QRCode !== 'function') {
    target.innerHTML =
      '<div class="qr-error">Offline QR library is not installed. Run npm install qrcodejs@1.0.0 --save-exact.</div>';
    return;
  }

  try {
    qrInstance = new QRCode(target, {
      text: address,
      width: 260,
      height: 260,
      colorDark: '#111827',
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.M
    });
  } catch (error) {
    console.error('Could not create Local Room QR:', error);

    target.innerHTML =
      '<div class="qr-error">Could not generate the QR code.</div>';
  }
}

function openJoinQr() {
  const modal = $('mobileRoomQrModal');

  const address = String(
    mobileRoomStatus?.connectUrl ||
    mobileRoomStatus?.url ||
    $('mobileRoomUrl')?.value ||
    ''
  ).trim();

  if (!mobileRoomStatus?.running || !address) {
    alert('Start the Local Room first so a player address can be generated.');
    return;
  }

  renderJoinQr(true);
  modal?.classList.remove('hidden');
}

function renderPrivateNetwork(status) {
  privateNetworkStatus = status || {};

  const badge = $('privateNetworkBadge');
  const details = $('privateNetworkDetails');
  const startButton = $('privateNetworkStartBtn');
  const stopButton = $('privateNetworkStopBtn');
  const settingsButton = $('privateNetworkSettingsBtn');

  const supported = Boolean(status?.supported);
  const running = Boolean(status?.running);
  const hasError = supported && Boolean(status?.message) && !running;

  if (badge) {
    badge.textContent = running
      ? 'RUNNING'
      : supported
        ? (hasError ? 'NEEDS SETUP' : 'OFF')
        : 'WINDOWS';

    badge.classList.toggle('on', running);
    badge.classList.toggle('error', hasError);
  }

  if (details) {
    if (running) {
      const pieces = [];

      if (status?.ssid) {
        pieces.push(`<strong>Network:</strong> ${status.ssid}`);
      }

      if (status?.password) {
        pieces.push(`<strong>Password:</strong> ${status.password}`);
      }

      pieces.push(
        `<strong>Connected:</strong> ${Number(status?.clientCount || 0)}`
      );

      details.innerHTML = pieces.join(' &nbsp;·&nbsp; ');
    } else {
      details.textContent =
        status?.message ||
        (
          supported
            ? 'Windows private network is ready to start.'
            : 'Private-network auto control will be available in the Windows build.'
        );
    }
  }

  startButton?.classList.toggle('hidden', running || !supported);
  stopButton?.classList.toggle('hidden', !running || !supported);

  if (settingsButton) {
    settingsButton.classList.toggle('hidden', status?.platform !== 'win32');
  }
}

async function refreshPrivateNetworkStatus() {
  try {
    renderPrivateNetwork(
      await window.electronAPI.privateNetworkGetStatus()
    );
  } catch (error) {
    console.error('Could not read private-network status:', error);

    renderPrivateNetwork({
      supported: false,
      platform: 'unknown',
      message: error.message || 'Could not read private-network status.'
    });
  }
}

function renderNetworkAddresses(status) {
  const row = $('mobileRoomNetworkAddressRow');
  const select = $('mobileRoomNetworkAddress');

  if (!row || !select) {
    return;
  }

  const addresses = Array.isArray(status?.networkAddresses)
    ? status.networkAddresses
    : [];

  row.classList.toggle(
    'hidden',
    !status?.running && addresses.length <= 1
  );

  select.innerHTML = '';

  const automatic = document.createElement('option');
  automatic.value = 'auto';
  automatic.textContent =
    status?.address && status.address !== '127.0.0.1'
      ? `Automatic (${status.address})`
      : 'Automatic';
  select.appendChild(automatic);

  addresses.forEach((candidate) => {
    const option = document.createElement('option');
    option.value = candidate.address;
    option.textContent =
      candidate.interfaceName
        ? `${candidate.address} — ${candidate.interfaceName}`
        : candidate.address;
    select.appendChild(option);
  });

  if (
    status?.preferredAddress &&
    addresses.some(
      (candidate) =>
        candidate.address === status.preferredAddress
    )
  ) {
    select.value = status.preferredAddress;
  } else {
    select.value = 'auto';
  }

  select.disabled = addresses.length === 0;
}

function renderStatus(status) {
  mobileRoomStatus = status || { running: false };
  const running = Boolean(status?.running);

  if ($('mobileRoomStatusBadge')) {
    $('mobileRoomStatusBadge').textContent = running ? 'RUNNING' : 'OFF';
    $('mobileRoomStatusBadge').classList.toggle('running', running);
  }

  $('mobileRoomStartBtn')?.classList.toggle('hidden', running);
  $('mobileRoomStopBtn')?.classList.toggle('hidden', !running);
  $('mobileRoomConnectionBox')?.classList.toggle('hidden', !running);

  if ($('mobileRoomMode')) $('mobileRoomMode').value = status?.mode || 'approval';
  if ($('mobileRoomRound')) $('mobileRoomRound').textContent = `Game ${status?.roundNumber || 1}`;

  const cartelaLabel = status?.cartelaLabel || status?.cartelaType || 'Cartela';
  const totalCards = Number(status?.totalCards || 0);

  if ($('mobileRoomCartelaLabel')) {
    $('mobileRoomCartelaLabel').textContent = cartelaLabel;
  }

  if ($('mobileRoomCartelaCount')) {
    $('mobileRoomCartelaCount').textContent =
      `${totalCards} cartela${totalCards === 1 ? '' : 's'} available`;
  }

  const selection = $('mobileRoomSelectionState');
  if (selection) {
    const open = status?.selectionOpen !== false;
    selection.textContent = open ? 'Selection Open' : 'Selection Locked';
    selection.classList.toggle('selection-open', open);
    selection.classList.toggle('selection-locked', !open);
  }

  renderNetworkAddresses(status);

  if ($('mobileRoomUrl')) $('mobileRoomUrl').value = status?.connectUrl || '';
  if ($('mobileRoomCode')) $('mobileRoomCode').textContent = status?.roomCode || '—';
  if ($('mobileRoomConnected')) $('mobileRoomConnected').textContent = String(status?.connectedCount || 0);
  if ($('mobileRoomApproved')) $('mobileRoomApproved').textContent = String(status?.approvedCount || 0);

  const warning = $('mobileRoomNetworkWarning');
  if (warning) {
    warning.classList.toggle(
      'hidden',
      !running || (status?.address && status.address !== '127.0.0.1')
    );
  }

  renderDevices(status);

  const qrModal = $('mobileRoomQrModal');

  if (qrModal && !qrModal.classList.contains('hidden')) {
    renderJoinQr();
  }
}

async function refreshStatus() {
  try {
    renderStatus(await window.electronAPI.mobileRoomGetStatus());
  } catch (error) {
    console.error('Could not read local cartela room status:', error);
  }
}

function bindControls() {
  $('mobileRoomQrBtn')?.addEventListener('click', openJoinQr);

  $('mobileRoomQrCloseBtn')?.addEventListener('click', closeJoinQr);

  $('mobileRoomQrModal')?.addEventListener('click', (event) => {
    if (event.target === $('mobileRoomQrModal')) {
      closeJoinQr();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeJoinQr();
    }
  });

  $('mobileRoomBackBtn')?.addEventListener('click', () => {
    window.electronAPI.mobileRoomCloseControlWindow();
  });

  $('mobileRoomStartBtn')?.addEventListener('click', async () => {
    try {
      renderStatus(await window.electronAPI.mobileRoomStart({
        mode: $('mobileRoomMode')?.value || 'approval'
      }));
    } catch (error) {
      console.error('Could not start Local Cartela Room:', error);
      alert(error.message || 'Could not start Local Cartela Room. Open the Local Room from Bingo Offline first.');
    }
  });

  $('mobileRoomStopBtn')?.addEventListener('click', async () => {
    try {
      renderStatus(await window.electronAPI.mobileRoomStop());
    } catch (error) {
      console.error('Could not stop Local Cartela Room:', error);
    }
  });

  $('mobileRoomMode')?.addEventListener('change', async (event) => {
    if (!mobileRoomStatus?.running) return;
    try {
      renderStatus(await window.electronAPI.mobileRoomSetMode(event.target.value));
    } catch (error) {
      console.error('Could not change Local Cartela Room access mode:', error);
    }
  });

  $('mobileRoomRefreshBtn')?.addEventListener('click', async () => {
    try {
      renderStatus(
        await window.electronAPI.mobileRoomRefreshAddress()
      );
    } catch (error) {
      console.error('Could not refresh Local Room address:', error);
      await refreshStatus();
    }

    await refreshPrivateNetworkStatus();
  });

  $('mobileRoomNetworkAddress')?.addEventListener(
    'change',
    async (event) => {
      try {
        renderStatus(
          await window.electronAPI.mobileRoomSetAddress(
            event.target.value
          )
        );
      } catch (error) {
        console.error('Could not select Local Room address:', error);
        alert(
          error.message ||
          'That network address is no longer available.'
        );
        await refreshStatus();
      }
    }
  );

  $('privateNetworkStartBtn')?.addEventListener('click', async () => {
    const button = $('privateNetworkStartBtn');

    if (button) {
      button.disabled = true;
      button.textContent = 'Starting…';
    }

    try {
      const result = await window.electronAPI.privateNetworkStart();

      renderPrivateNetwork(result?.status);

      if (!result?.success) {
        alert(
          `${result?.error || 'Windows could not start the private network.'}

` +
          'Use "Windows Settings" to configure Mobile Hotspot once, then try again.'
        );
      }

      try {
        renderStatus(
          await window.electronAPI.mobileRoomRefreshAddress()
        );
      } catch {
        await refreshStatus();
      }
    } catch (error) {
      console.error('Could not start private network:', error);
      alert(error.message || 'Could not start private network.');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'Start';
      }
    }
  });

  $('privateNetworkStopBtn')?.addEventListener('click', async () => {
    const button = $('privateNetworkStopBtn');

    if (button) {
      button.disabled = true;
      button.textContent = 'Stopping…';
    }

    try {
      const result = await window.electronAPI.privateNetworkStop();
      renderPrivateNetwork(result?.status);

      if (!result?.success) {
        alert(result?.error || 'Could not stop private network.');
      }

      try {
        renderStatus(
          await window.electronAPI.mobileRoomRefreshAddress()
        );
      } catch {
        await refreshStatus();
      }
    } catch (error) {
      console.error('Could not stop private network:', error);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'Stop';
      }
    }
  });

  $('privateNetworkSettingsBtn')?.addEventListener('click', async () => {
    try {
      const result = await window.electronAPI.privateNetworkOpenSettings();

      if (!result?.success && result?.error) {
        alert(result.error);
      }
    } catch (error) {
      console.error('Could not open Windows Mobile Hotspot settings:', error);
    }
  });

  $('mobileRoomCopyBtn')?.addEventListener('click', async () => {
    const input = $('mobileRoomUrl');
    if (!input?.value) return;

    try {
      await navigator.clipboard.writeText(input.value);
    } catch {
      input.focus();
      input.select();
      document.execCommand('copy');
    }

    const button = $('mobileRoomCopyBtn');
    if (button) {
      const original = button.textContent;
      button.textContent = 'Copied';
      setTimeout(() => { button.textContent = original; }, 1200);
    }
  });

  window.electronAPI.onMobileRoomStatus((status) => {
    renderStatus(status);
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  bindControls();

  await Promise.all([
    refreshStatus(),
    refreshPrivateNetworkStatus()
  ]);

  if (privateNetworkStatus?.platform === 'win32') {
    privateNetworkPoll = setInterval(() => {
      if (!document.hidden) {
        refreshPrivateNetworkStatus();
      }
    }, 60000);
  }
});

window.addEventListener('beforeunload', () => {
  if (privateNetworkPoll) {
    clearInterval(privateNetworkPoll);
    privateNetworkPoll = null;
  }
});
