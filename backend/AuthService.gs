function initializeAdminCredentials_() {
  var properties = PropertiesService.getScriptProperties();
  var existingHash = properties.getProperty(SCRIPT_PROPERTY_KEYS.adminPasswordHash);
  if (existingHash) {
    properties.deleteProperty(SCRIPT_PROPERTY_KEYS.adminInitialPassword);
    return false;
  }

  var username = properties.getProperty(SCRIPT_PROPERTY_KEYS.adminUsername);
  var password = properties.getProperty(SCRIPT_PROPERTY_KEYS.adminInitialPassword);
  if (!username || !password) {
    throw new Error(
      'Set ADMIN_USERNAME and ADMIN_INITIAL_PASSWORD in Script Properties before setupProject().'
    );
  }

  var salt = Utilities.getUuid() + Utilities.getUuid();
  var hash = hashAdminPassword_(password, salt, ADMIN_PASSWORD_HASH_ITERATIONS);
  properties.setProperties({
    ADMIN_USERNAME: username.trim(),
    ADMIN_PASSWORD_SALT: salt,
    ADMIN_PASSWORD_HASH: hash,
    ADMIN_PASSWORD_ITERATIONS: String(ADMIN_PASSWORD_HASH_ITERATIONS),
  });
  properties.deleteProperty(SCRIPT_PROPERTY_KEYS.adminInitialPassword);
  return true;
}

function hashAdminPassword_(password, salt, iterations) {
  if (typeof password !== 'string' || !password || typeof salt !== 'string' || !salt) {
    throw new Error('Admin password and salt are required.');
  }
  var rounds = Number(iterations);
  if (!Number.isInteger(rounds) || rounds < 10000) {
    throw new Error('Admin password hash iteration count is invalid.');
  }

  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + ':' + password,
    Utilities.Charset.UTF_8
  );
  for (var index = 1; index < rounds; index += 1) {
    digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, digest);
  }
  return Utilities.base64EncodeWebSafe(digest);
}

function hashAdminSessionToken_(token) {
  if (typeof token !== 'string' || token.length < 32 || token.length > 512) return '';
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    token,
    Utilities.Charset.UTF_8
  );
  return 'sha256:' + Utilities.base64EncodeWebSafe(digest);
}

function loginAdmin_(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return apiResult_(false, null, 'Username and password are required.', 'INVALID_REQUEST');
  }

  return withScriptLock_(function () {
    var username = typeof payload.username === 'string' ? payload.username.trim() : '';
    var password = typeof payload.password === 'string' ? payload.password : '';
    if (!username || !password || username.length > 128 || password.length > 256) {
      return registerAdminLoginFailure_();
    }

    var cache = CacheService.getScriptCache();
    var failures = Number(cache.get(ADMIN_LOGIN_FAILURE_CACHE_KEY) || 0);
    if (failures >= ADMIN_LOGIN_MAX_FAILURES) {
      return apiResult_(
        false,
        null,
        'Too many unsuccessful sign-in attempts. Try again in 15 minutes.',
        'AUTH_RATE_LIMITED'
      );
    }

    var properties = PropertiesService.getScriptProperties();
    var configuredUsername = properties.getProperty(SCRIPT_PROPERTY_KEYS.adminUsername) || '';
    var salt = properties.getProperty(SCRIPT_PROPERTY_KEYS.adminPasswordSalt) || '';
    var expectedHash = properties.getProperty(SCRIPT_PROPERTY_KEYS.adminPasswordHash) || '';
    var iterations = Number(
      properties.getProperty(SCRIPT_PROPERTY_KEYS.adminPasswordIterations) ||
        ADMIN_PASSWORD_HASH_ITERATIONS
    );
    if (!configuredUsername || !salt || !expectedHash) {
      return apiResult_(false, null, 'Admin sign-in is not configured.', 'AUTH_NOT_CONFIGURED');
    }

    var candidateHash = hashAdminPassword_(password, salt, iterations);
    if (
      !constantTimeStringEquals_(username.toLowerCase(), configuredUsername.toLowerCase()) ||
      !constantTimeStringEquals_(candidateHash, expectedHash)
    ) {
      return registerAdminLoginFailure_();
    }

    var now = new Date();
    var token = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid();
    var expiresAt = new Date(now.getTime() + ADMIN_SESSION_HOURS * 60 * 60 * 1000);
    appendSheetRecord_('Sessions', {
      id: Utilities.getUuid(),
      username: configuredUsername,
      tokenHash: hashAdminSessionToken_(token),
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      revokedAt: '',
      lastSeenAt: now.toISOString(),
    });
    cache.remove(ADMIN_LOGIN_FAILURE_CACHE_KEY);

    return apiResult_(
      true,
      { token: token, username: configuredUsername, expiresAt: expiresAt.toISOString() },
      'Signed in.',
      ''
    );
  });
}

function registerAdminLoginFailure_() {
  var cache = CacheService.getScriptCache();
  var failures = Number(cache.get(ADMIN_LOGIN_FAILURE_CACHE_KEY) || 0) + 1;
  cache.put(
    ADMIN_LOGIN_FAILURE_CACHE_KEY,
    String(failures),
    ADMIN_LOGIN_WINDOW_SECONDS
  );
  if (failures >= ADMIN_LOGIN_MAX_FAILURES) {
    return apiResult_(
      false,
      null,
      'Too many unsuccessful sign-in attempts. Try again in 15 minutes.',
      'AUTH_RATE_LIMITED'
    );
  }
  return apiResult_(false, null, 'Username or password is incorrect.', 'INVALID_CREDENTIALS');
}

function logoutAdmin_(token) {
  return withScriptLock_(function () {
    var session = getAdminSession_(token, new Date());
    if (!session) {
      return apiResult_(false, null, 'The admin session is invalid or expired.', 'AUTH_REQUIRED');
    }

    var tokenHash = hashAdminSessionToken_(token);
    var stored = findSheetRecord_('Sessions', 'tokenHash', tokenHash);
    if (!stored) {
      return apiResult_(false, null, 'The admin session is invalid or expired.', 'AUTH_REQUIRED');
    }
    updateSheetRecordAtRow_('Sessions', stored.rowNumber, {
      revokedAt: new Date().toISOString(),
    });
    return apiResult_(true, { loggedOut: true }, 'Signed out.', '');
  });
}

function changeAdminPassword_(payload, token) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return apiResult_(false, null, 'Current and new passwords are required.', 'INVALID_REQUEST');
  }
  var currentPassword =
    typeof payload.currentPassword === 'string' ? payload.currentPassword : '';
  var newPassword = typeof payload.newPassword === 'string' ? payload.newPassword : '';
  if (newPassword.length < ADMIN_PASSWORD_MIN_LENGTH || newPassword.length > 256) {
    return apiResult_(
      false,
      null,
      'The new password must be at least 12 characters.',
      'PASSWORD_POLICY'
    );
  }

  return withScriptLock_(function () {
    var session = getAdminSession_(token, new Date());
    if (!session) {
      return apiResult_(false, null, 'The admin session is invalid or expired.', 'AUTH_REQUIRED');
    }

    var properties = PropertiesService.getScriptProperties();
    var salt = properties.getProperty(SCRIPT_PROPERTY_KEYS.adminPasswordSalt) || '';
    var expectedHash = properties.getProperty(SCRIPT_PROPERTY_KEYS.adminPasswordHash) || '';
    var iterations = Number(
      properties.getProperty(SCRIPT_PROPERTY_KEYS.adminPasswordIterations) ||
        ADMIN_PASSWORD_HASH_ITERATIONS
    );
    var currentHash = currentPassword ? hashAdminPassword_(currentPassword, salt, iterations) : '';
    if (!constantTimeStringEquals_(currentHash, expectedHash)) {
      return apiResult_(false, null, 'Current password is incorrect.', 'INVALID_CREDENTIALS');
    }
    if (currentPassword === newPassword) {
      return apiResult_(
        false,
        null,
        'Choose a new password different from your current password.',
        'PASSWORD_UNCHANGED'
      );
    }

    var newSalt = Utilities.getUuid() + Utilities.getUuid();
    var newHash = hashAdminPassword_(newPassword, newSalt, ADMIN_PASSWORD_HASH_ITERATIONS);
    properties.setProperties({
      ADMIN_PASSWORD_SALT: newSalt,
      ADMIN_PASSWORD_HASH: newHash,
      ADMIN_PASSWORD_ITERATIONS: String(ADMIN_PASSWORD_HASH_ITERATIONS),
    });
    properties.deleteProperty(SCRIPT_PROPERTY_KEYS.adminInitialPassword);

    var now = new Date().toISOString();
    readSheetRecords_('Sessions').forEach(function (record) {
      if (record.username === session.username && !record.revokedAt) {
        updateSheetRecordFields_('Sessions', 'id', record.id, { revokedAt: now });
      }
    });
    return apiResult_(true, { passwordChanged: true }, 'Password changed.', '');
  });
}

function constantTimeStringEquals_(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  var difference = left.length ^ right.length;
  var length = Math.max(left.length, right.length);
  for (var index = 0; index < length; index += 1) {
    difference |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return difference === 0;
}

function getAdminSession_(token, now) {
  var tokenHash = hashAdminSessionToken_(token);
  if (!tokenHash) return null;
  var stored = findSheetRecord_('Sessions', 'tokenHash', tokenHash);
  if (!stored) return null;
  var record = stored.record;
  var expiresAt = Date.parse(record.expiresAt);
  if (
    !record.username ||
    record.revokedAt ||
    !Number.isFinite(expiresAt) ||
    expiresAt <= now.getTime()
  ) {
    return null;
  }
  updateSheetRecordAtRow_('Sessions', stored.rowNumber, {
    lastSeenAt: now.toISOString(),
  });
  return { username: record.username };
}
