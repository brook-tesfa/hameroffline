'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { app, ipcMain, safeStorage } = require('electron');

const PRODUCT_ID = 'bingo-offline-secure-v1';
const LICENSE_PREFIX = 'BO1';
const LICENSE_FILE = 'bingo-offline-secure.license';
const TPM_KEY_NAME = 'BingoOfflineDeviceKeyV1';

let cachedIdentity = null;
let ipcInstalled = false;

function formatHex(prefix, hex) {
  const body = String(hex || '')
    .replace(/[^a-fA-F0-9]/g, '')
    .toUpperCase()
    .slice(0, 32);

  const grouped =
    body.match(/.{1,4}/g)?.join('-') || body;

  return `${prefix}-${grouped}`;
}

function hashIdentity(prefix, value) {
  const digest = crypto
    .createHash('sha256')
    .update(`${PRODUCT_ID}:${value}`)
    .digest('hex')
    .slice(0, 32);

  return formatHex(prefix, digest);
}

function powershell(script) {
  return String(
    execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        script
      ],
      {
        windowsHide: true,
        encoding: 'utf8',
        timeout: 12000,
        maxBuffer: 1024 * 1024
      }
    ) || ''
  ).trim();
}

function getWindowsTpmIdentity() {
  const script = String.raw`
$ErrorActionPreference = 'Stop'

$name = '${TPM_KEY_NAME}'
$provider = New-Object System.Security.Cryptography.CngProvider('Microsoft Platform Crypto Provider')
$key = $null

try {
  $key = [System.Security.Cryptography.CngKey]::Open(
    $name,
    $provider
  )
} catch {
  $params = New-Object System.Security.Cryptography.CngKeyCreationParameters
  $params.Provider = $provider
  $params.KeyUsage = [System.Security.Cryptography.CngKeyUsages]::Signing
  $params.ExportPolicy = [System.Security.Cryptography.CngExportPolicies]::None
  $params.KeyCreationOptions = [System.Security.Cryptography.CngKeyCreationOptions]::None

  $key = [System.Security.Cryptography.CngKey]::Create(
    [System.Security.Cryptography.CngAlgorithm]::Rsa,
    $name,
    $params
  )
}

$pub = $key.Export(
  [System.Security.Cryptography.CngKeyBlobFormat]::GenericPublicBlob
)

$rsa = New-Object System.Security.Cryptography.RSACng($key)
$challenge = [System.Text.Encoding]::UTF8.GetBytes('BingoOffline-TPM-Proof-v1')

$sig = $rsa.SignData(
  $challenge,
  [System.Security.Cryptography.HashAlgorithmName]::SHA256,
  [System.Security.Cryptography.RSASignaturePadding]::Pkcs1
)

$proofOk = $rsa.VerifyData(
  $challenge,
  $sig,
  [System.Security.Cryptography.HashAlgorithmName]::SHA256,
  [System.Security.Cryptography.RSASignaturePadding]::Pkcs1
)

$tpmPresent = $true
$tpmReady = $true

try {
  $tpm = Get-Tpm
  $tpmPresent = [bool]$tpm.TpmPresent
  $tpmReady = [bool]$tpm.TpmReady
} catch {}

$result = [PSCustomObject]@{
  provider = $key.Provider.Provider
  publicKey = [Convert]::ToBase64String($pub)
  proofOk = [bool]$proofOk
  tpmPresent = [bool]$tpmPresent
  tpmReady = [bool]$tpmReady
}

$rsa.Dispose()
$key.Dispose()

$result | ConvertTo-Json -Compress
`;

  const parsed = JSON.parse(powershell(script));

  const provider =
    String(parsed.provider || '');

  const proofOk =
    parsed.proofOk === true;

  const publicKey =
    String(parsed.publicKey || '');

  if (
    provider !==
      'Microsoft Platform Crypto Provider' ||
    !proofOk ||
    !publicKey
  ) {
    throw new Error(
      'TPM Platform Crypto Provider proof failed.'
    );
  }

  return {
    deviceCode:
      hashIdentity('TPM', publicKey),
    hardwareBound: true,
    securityMode: 'TPM',
    provider,
    tpmPresent:
      parsed.tpmPresent !== false,
    tpmReady:
      parsed.tpmReady !== false,
    proofOk
  };
}

function getWindowsFallbackIdentity() {
  const script = String.raw`
$ErrorActionPreference = 'SilentlyContinue'

$machineGuid = (
  Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Cryptography'
).MachineGuid

$uuid = (
  Get-CimInstance Win32_ComputerSystemProduct
).UUID

$bios = (
  Get-CimInstance Win32_BIOS
).SerialNumber

$board = (
  Get-CimInstance Win32_BaseBoard
).SerialNumber

[PSCustomObject]@{
  machineGuid = $machineGuid
  uuid = $uuid
  bios = $bios
  board = $board
} | ConvertTo-Json -Compress
`;

  let data = {};

  try {
    data = JSON.parse(
      powershell(script)
    );
  } catch {}

  const fingerprint = [
    data.machineGuid || '',
    data.uuid || '',
    data.bios || '',
    data.board || '',
    os.hostname(),
    os.arch()
  ].join('|');

  return {
    deviceCode:
      hashIdentity('SW', fingerprint),
    hardwareBound: false,
    securityMode: 'COMPATIBILITY',
    provider: 'software-fingerprint',
    tpmPresent: false,
    tpmReady: false,
    proofOk: false
  };
}

function getNonWindowsIdentity() {
  let raw = '';

  if (process.platform === 'darwin') {
    try {
      raw = execFileSync(
        '/usr/sbin/ioreg',
        [
          '-rd1',
          '-c',
          'IOPlatformExpertDevice'
        ],
        {
          encoding: 'utf8',
          timeout: 5000
        }
      );
    } catch {}
  } else {
    for (
      const candidate of
      [
        '/etc/machine-id',
        '/var/lib/dbus/machine-id'
      ]
    ) {
      try {
        if (fs.existsSync(candidate)) {
          raw += fs.readFileSync(
            candidate,
            'utf8'
          );
          break;
        }
      } catch {}
    }
  }

  raw +=
    `|${os.hostname()}|${os.arch()}|${os.platform()}`;

  return {
    deviceCode:
      hashIdentity('DEV', raw),
    hardwareBound: false,
    securityMode: 'DEVELOPMENT',
    provider: process.platform,
    tpmPresent: false,
    tpmReady: false,
    proofOk: false
  };
}

function getDeviceIdentity() {
  if (cachedIdentity) {
    return cachedIdentity;
  }

  if (process.platform === 'win32') {
    try {
      cachedIdentity =
        getWindowsTpmIdentity();

      return cachedIdentity;
    } catch (error) {
      console.warn(
        '[License] TPM identity unavailable:',
        error.message
      );

      cachedIdentity =
        getWindowsFallbackIdentity();

      return cachedIdentity;
    }
  }

  cachedIdentity =
    getNonWindowsIdentity();

  return cachedIdentity;
}

function strictTpmRequired() {
  // Prefer TPM whenever available, but do not reject older PCs.
  // Windows machines without TPM use the existing SW-* compatibility
  // identity and remain bound to that device code.
  return false;
}

function getPublicKeyPath() {
  const candidates = [
    path.join(
      process.resourcesPath || '',
      'security',
      'license-public.pem'
    ),
    path.join(
      __dirname,
      '..',
      'resources',
      'security',
      'license-public.pem'
    )
  ];

  for (const candidate of candidates) {
    if (
      candidate &&
      fs.existsSync(candidate)
    ) {
      return candidate;
    }
  }

  throw new Error(
    'License public key is missing.'
  );
}

function getLicensePath() {
  return path.join(
    app.getPath('userData'),
    LICENSE_FILE
  );
}

function normalizeCode(code) {
  return String(code || '')
    .trim()
    .replace(/\s+/g, '');
}

function encodeStoredLicense(code) {
  const normalized =
    normalizeCode(code);

  if (
    safeStorage.isEncryptionAvailable()
  ) {
    return JSON.stringify({
      format: 'BOLS1',
      protected: true,
      data: safeStorage
        .encryptString(normalized)
        .toString('base64')
    });
  }

  return JSON.stringify({
    format: 'BOLS1',
    protected: false,
    data: Buffer
      .from(normalized, 'utf8')
      .toString('base64')
  });
}

function decodeStoredLicense(text) {
  const raw =
    String(text || '').trim();

  if (!raw) {
    throw new Error(
      'Stored license is empty.'
    );
  }

  if (
    raw.startsWith(
      `${LICENSE_PREFIX}.`
    )
  ) {
    return raw;
  }

  let wrapper;

  try {
    wrapper = JSON.parse(raw);
  } catch {
    throw new Error(
      'Stored license format is invalid.'
    );
  }

  if (
    !wrapper ||
    wrapper.format !== 'BOLS1' ||
    !wrapper.data
  ) {
    throw new Error(
      'Stored license format is invalid.'
    );
  }

  if (wrapper.protected === true) {
    if (
      !safeStorage.isEncryptionAvailable()
    ) {
      throw new Error(
        'OS-protected license storage is unavailable.'
      );
    }

    return safeStorage.decryptString(
      Buffer.from(
        wrapper.data,
        'base64'
      )
    );
  }

  return Buffer.from(
    wrapper.data,
    'base64'
  ).toString('utf8');
}

function verifyLicenseCode(code) {
  const normalized =
    normalizeCode(code);

  const parts =
    normalized.split('.');

  if (
    parts.length !== 3 ||
    parts[0] !== LICENSE_PREFIX
  ) {
    throw new Error(
      'Invalid activation-code format.'
    );
  }

  const [
    ,
    payloadB64,
    signatureB64
  ] = parts;

  const publicKey =
    fs.readFileSync(
      getPublicKeyPath(),
      'utf8'
    );

  const signedText =
    `${LICENSE_PREFIX}.${payloadB64}`;

  const signatureValid =
    crypto.verify(
      null,
      Buffer.from(
        signedText,
        'utf8'
      ),
      publicKey,
      Buffer.from(
        signatureB64,
        'base64url'
      )
    );

  if (!signatureValid) {
    throw new Error(
      'Activation signature is invalid.'
    );
  }

  let payload;

  try {
    payload = JSON.parse(
      Buffer.from(
        payloadB64,
        'base64url'
      ).toString('utf8')
    );
  } catch {
    throw new Error(
      'Activation payload is invalid.'
    );
  }

  if (
    payload.product !== PRODUCT_ID
  ) {
    throw new Error(
      'This activation belongs to another product.'
    );
  }

  const identity =
    getDeviceIdentity();

  if (
    String(
      payload.deviceCode || ''
    ).toUpperCase() !==
    identity.deviceCode.toUpperCase()
  ) {
    throw new Error(
      'This activation belongs to another computer.'
    );
  }

  if (
    strictTpmRequired() &&
    !identity.hardwareBound
  ) {
    throw new Error(
      'TPM hardware security is required on this Windows installation.'
    );
  }

  if (
    strictTpmRequired() &&
    payload.hardwareBound !== true
  ) {
    throw new Error(
      'This packaged Windows build requires a TPM-bound activation.'
    );
  }

  if (payload.expiresAt) {
    const expiry =
      Date.parse(payload.expiresAt);

    if (
      !Number.isFinite(expiry) ||
      Date.now() > expiry
    ) {
      throw new Error(
        'This activation has expired.'
      );
    }
  }

  if (
    !payload.licenseId ||
    typeof payload.licenseId !==
      'string'
  ) {
    throw new Error(
      'Activation license ID is invalid.'
    );
  }

  if (
    !payload.bingoName ||
    typeof payload.bingoName !==
      'string'
  ) {
    throw new Error(
      'Activation Bingo name is invalid.'
    );
  }

  return {
    version:
      payload.version || 1,
    product: payload.product,
    licenseId:
      payload.licenseId,
    bingoName:
      payload.bingoName.trim(),
    deviceCode:
      payload.deviceCode,
    hardwareBound:
      payload.hardwareBound === true,
    issuedAt:
      payload.issuedAt || null,
    expiresAt:
      payload.expiresAt || null,
    security: identity
  };
}

function activateLicense(code) {
  const license =
    verifyLicenseCode(code);

  fs.writeFileSync(
    getLicensePath(),
    encodeStoredLicense(code),
    {
      encoding: 'utf8',
      mode: 0o600
    }
  );

  return license;
}

function getStatus() {
  if (
    !app.isPackaged &&
    process.env
      .BINGO_LICENSE_DEV_BYPASS ===
      '1'
  ) {
    return {
      valid: true,
      activated: true,
      developmentBypass: true,
      license: {
        bingoName:
          'Bingo Offline Development'
      },
      security:
        getDeviceIdentity()
    };
  }

  const identity =
    getDeviceIdentity();

  if (
    strictTpmRequired() &&
    !identity.hardwareBound
  ) {
    return {
      valid: false,
      activated: false,
      reason: 'TPM_REQUIRED',
      deviceCode:
        identity.deviceCode,
      security: identity
    };
  }

  const licensePath =
    getLicensePath();

  if (
    !fs.existsSync(licensePath)
  ) {
    return {
      valid: false,
      activated: false,
      reason: 'NOT_ACTIVATED',
      deviceCode:
        identity.deviceCode,
      security: identity
    };
  }

  try {
    const stored =
      fs.readFileSync(
        licensePath,
        'utf8'
      );

    const token =
      decodeStoredLicense(stored);

    const license =
      verifyLicenseCode(token);

    return {
      valid: true,
      activated: true,
      license,
      deviceCode:
        identity.deviceCode,
      security: identity
    };
  } catch (error) {
    return {
      valid: false,
      activated: true,
      reason: 'INVALID_LICENSE',
      error: error.message,
      deviceCode:
        identity.deviceCode,
      security: identity
    };
  }
}

function installIpc(
  {
    onActivationComplete
  } = {}
) {
  if (ipcInstalled) {
    return;
  }

  ipcInstalled = true;

  ipcMain.handle(
    'secure-license-get-device',
    async () => {
      const identity =
        getDeviceIdentity();

      return {
        deviceCode:
          identity.deviceCode,
        security: {
          hardwareBound:
            identity.hardwareBound,
          securityMode:
            identity.securityMode,
          provider:
            identity.provider,
          tpmPresent:
            identity.tpmPresent,
          tpmReady:
            identity.tpmReady,
          proofOk:
            identity.proofOk,
          strictTpmRequired:
            strictTpmRequired()
        }
      };
    }
  );

  ipcMain.handle(
    'secure-license-get-status',
    async () => getStatus()
  );

  ipcMain.handle(
    'secure-license-activate',
    async (_event, code) => {
      try {
        const identity =
          getDeviceIdentity();

        if (
          strictTpmRequired() &&
          !identity.hardwareBound
        ) {
          return {
            success: false,
            error:
              'TPM 2.0 hardware binding is required. Enable TPM in BIOS/UEFI and try again.'
          };
        }

        return {
          success: true,
          license:
            activateLicense(code)
        };
      } catch (error) {
        return {
          success: false,
          error: error.message
        };
      }
    }
  );

  ipcMain.on(
    'secure-license-activation-complete',
    () => {
      if (
        typeof onActivationComplete ===
        'function'
      ) {
        onActivationComplete();
      }
    }
  );
}

module.exports = {
  PRODUCT_ID,
  LICENSE_PREFIX,
  getDeviceIdentity,
  getStatus,
  activateLicense,
  verifyLicenseCode,
  installIpc
};
