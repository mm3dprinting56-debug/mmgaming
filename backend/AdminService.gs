function getAdminData_(token) {
  var result = withScriptLock_(function () {
    var admin = getAdminSession_(token, new Date());
    if (!admin) {
      return { errorCode: 'AUTH_REQUIRED', message: 'A valid admin session is required.' };
    }

    var context = getBackendBookingContext_(true);
    var catalog = getAdminCatalog_(context);
    var bookings = context.bookings
      .map(function (booking) {
        return buildBookingConfirmation_(
          booking,
          context.bookingSessions,
          context.bookingHistory
        );
      })
      .sort(function (left, right) {
        return Date.parse(right.createdAt) - Date.parse(left.createdAt);
      });

    return {
      data: {
        username: admin.username,
        store: {
          version: 1,
          stations: catalog.stations,
          games: catalog.games,
          posters: catalog.posters,
          slotOverrides: catalog.slotOverrides,
          scheduleExtensions: catalog.scheduleExtensions,
          bookings: bookings,
          publicBookedRanges: catalog.bookedRanges,
          settings: catalog.settings,
        },
        customers: context.customers.map(function (customer) {
          return {
            id: customer.id,
            name: customer.name,
            mobile: String(customer.mobile),
            email: customer.email || '',
            bookingIds: parseJsonCell_(customer.bookingIds, 'Customers.bookingIds'),
            createdAt: customer.createdAt,
            updatedAt: customer.updatedAt,
          };
        }),
        notifications: context.notifications.map(function (notification) {
          return {
            id: notification.id,
            bookingId: notification.bookingId,
            type: notification.type,
            recipient: notification.recipient,
            status: notification.status,
            attemptCount: Number(notification.attemptCount),
            createdAt: notification.createdAt,
            sentAt: notification.sentAt || '',
            lastError: notification.lastError || '',
          };
        }),
        remainingMailQuota: MailApp.getRemainingDailyQuota(),
        serverTime: new Date().toISOString(),
      },
    };
  });

  if (result.errorCode) {
    return apiResult_(false, null, result.message, result.errorCode);
  }
  return apiResult_(true, result.data, 'Admin data loaded.', '');
}

function getAdminCatalog_(context) {
  var catalog = getPublicCatalog_(context);
  var settings = context.settings;
  catalog.posters = context.posters.map(function (row) {
    return {
      id: row.id,
      gameId: row.gameId,
      stationId: row.stationId,
      title: row.title,
      subtitle: row.subtitle || '',
      imagePath: row.imagePath,
      focalStyle: row.focalStyle || 'full',
      order: Number(row.order),
      enabled: parseBooleanCell_(row.enabled, 'Posters.enabled'),
    };
  });
  catalog.settings = Object.assign({}, catalog.settings, {
    notificationsEnabled: settings.notificationsEnabled === true,
    printerPreferences: settings.printerPreferences,
  });
  return catalog;
}

function runAdminCatalogMutation_(action, payload, token) {
  var result = withScriptLock_(function () {
    var admin = getAdminSession_(token, new Date());
    if (!admin) {
      return { errorCode: 'AUTH_REQUIRED', message: 'A valid admin session is required.' };
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { errorCode: 'INVALID_REQUEST', message: 'A valid action payload is required.' };
    }

    var mutation = mutateAdminCatalog_(action, payload, admin);
    if (mutation.errorCode) return mutation;
    appendAdminMutationAudit_(admin.username, action, mutation.entityId || '', payload);
    return { data: mutation.data || { updated: true } };
  });
  if (result.errorCode) {
    return apiResult_(false, null, result.message, result.errorCode);
  }
  return apiResult_(true, result.data, 'Admin data updated.', '');
}

function mutateAdminCatalog_(action, payload, admin) {
  switch (action) {
    case 'addGame':
      return addAdminGame_(payload);
    case 'updateGame':
      return updateAdminGame_(payload);
    case 'deleteGame':
      return deleteAdminGame_(payload);
    case 'toggleGameEnabled':
      return toggleAdminGameEnabled_(payload);
    case 'addPoster':
      return addAdminPoster_(payload);
    case 'replacePoster':
      return replaceAdminPoster_(payload);
    case 'setPrimaryPoster':
      return setAdminPrimaryPoster_(payload);
    case 'removePoster':
      return removeAdminPoster_(payload);
    case 'reorderPoster':
      return reorderAdminPoster_(payload);
    case 'setSlotDisabled':
      return setAdminSlotDisabled_(payload);
    case 'addCustomSlot':
      return addAdminCustomSlot_(payload);
    case 'removeUnbookedSlot':
      return removeAdminUnbookedSlot_(payload);
    case 'extendStationSchedule':
      return extendAdminStationSchedule_(payload);
    case 'updateSettings':
      return updateAdminSettings_(payload);
    case 'releaseBookedSlotForNoShow':
      return releaseAdminBookedSlotForNoShow_(payload, admin);
    case 'uploadPoster':
      return uploadAdminPoster_(payload);
    default:
      return { errorCode: 'ACTION_NOT_IMPLEMENTED', message: 'This admin action is not available.' };
  }
}

function addAdminGame_(payload) {
  var stationId = String(payload.stationId || '');
  var station = readSheetRecords_('Stations').find(function (record) {
    return record.id === stationId && parseBooleanCell_(record.enabled, 'Stations.enabled');
  });
  var name = adminText_(payload.name, 80);
  var pricePerHour = Number(payload.pricePerHour);
  if (!station || !name || !Number.isFinite(pricePerHour) || pricePerHour <= 0) {
    return { errorCode: 'INVALID_GAME', message: 'Choose a station, enter a game name, and enter a valid hourly price.' };
  }
  var imagePath = String(payload.posterImagePath || '').trim();
  if (!isSafePosterPath_(imagePath)) {
    return { errorCode: 'INVALID_POSTER', message: 'Upload a poster or choose built-in artwork before saving the game.' };
  }

  var status = normalizeGameStatus_(payload.status, payload.enabled, payload.comingSoon);
  if (!status) {
    return { errorCode: 'INVALID_GAME', message: 'The game availability status is invalid.' };
  }
  var gameId = 'game-' + Utilities.getUuid();
  var game = {
    id: gameId,
    stationId: stationId,
    name: name,
    description: adminText_(payload.description, 1000) || 'Play ' + name + ' on our dedicated gaming setup.',
    enabled: status !== 'Hidden',
    status: status,
    comingSoon: status === 'Coming soon',
    archived: false,
    highlights: JSON.stringify(normalizeStringList_(payload.highlights, 12, 80)),
    videoPath: adminText_(payload.videoPath, 500),
    displayOrder: adminNumber_(payload.displayOrder, 0, 0, 10000),
    pricePer30Min: pricePerHour / 2,
    pricePerHour: pricePerHour,
    accentColor: isHexColor_(payload.accentColor) ? payload.accentColor : '#e1267f',
  };
  appendSheetRecord_('Games', game);
  appendSheetRecord_('Posters', {
    id: 'poster-' + Utilities.getUuid(),
    gameId: gameId,
    stationId: stationId,
    title: name,
    subtitle: 'Featured Title',
    imagePath: imagePath,
    focalStyle: 'full',
    order: 1,
    enabled: true,
  });
  return { data: { gameId: gameId }, entityId: gameId };
}

function updateAdminGame_(payload) {
  var gameId = adminId_(payload.gameId);
  var stored = gameId && findSheetRecord_('Games', 'id', gameId);
  if (!stored) return { errorCode: 'GAME_NOT_FOUND', message: 'This game was not found.' };

  var updates = {};
  if (payload.name !== undefined) {
    var name = adminText_(payload.name, 80);
    if (!name) return { errorCode: 'INVALID_GAME', message: 'Game name cannot be empty.' };
    updates.name = name;
  }
  if (payload.description !== undefined) updates.description = adminText_(payload.description, 1000);
  if (payload.pricePerHour !== undefined || payload.pricePer30Min !== undefined) {
    var hourly = payload.pricePerHour !== undefined
      ? Number(payload.pricePerHour)
      : Number(payload.pricePer30Min) * 2;
    if (!Number.isFinite(hourly) || hourly <= 0) {
      return { errorCode: 'INVALID_GAME', message: 'Game price must be greater than zero.' };
    }
    updates.pricePerHour = hourly;
    updates.pricePer30Min = hourly / 2;
  }
  if (payload.stationId !== undefined) {
    var stationExists = readSheetRecords_('Stations').some(function (record) {
      return record.id === payload.stationId;
    });
    if (!stationExists) return { errorCode: 'INVALID_GAME', message: 'The selected station was not found.' };
    updates.stationId = payload.stationId;
  }
  if (payload.status !== undefined || payload.enabled !== undefined || payload.comingSoon !== undefined) {
    var currentlyEnabled = parseBooleanCell_(stored.record.enabled, 'Games.enabled');
    var currentlyComingSoon = parseBooleanCell_(stored.record.comingSoon, 'Games.comingSoon');
    var status = '';
    if (payload.status !== undefined) {
      status = normalizeGameStatus_(payload.status, payload.enabled, payload.comingSoon);
    } else if (payload.enabled !== undefined) {
      status = normalizeGameStatus_(
        undefined,
        payload.enabled,
        payload.comingSoon !== undefined ? payload.comingSoon : currentlyComingSoon
      );
    } else {
      status = currentlyEnabled
        ? payload.comingSoon === true ? 'Coming soon' : 'Available'
        : 'Hidden';
    }
    if (!status) return { errorCode: 'INVALID_GAME', message: 'The game availability status is invalid.' };
    updates.status = status;
    updates.enabled = status !== 'Hidden';
    updates.comingSoon = status === 'Coming soon';
  }
  if (payload.archived !== undefined) {
    if (typeof payload.archived !== 'boolean') return { errorCode: 'INVALID_GAME', message: 'The archive flag is invalid.' };
    updates.archived = payload.archived;
    if (payload.archived) {
      updates.enabled = false;
      updates.status = 'Hidden';
    }
  }
  if (payload.highlights !== undefined) {
    updates.highlights = JSON.stringify(normalizeStringList_(payload.highlights, 12, 80));
  }
  if (payload.videoPath !== undefined) updates.videoPath = adminText_(payload.videoPath, 500);
  if (payload.displayOrder !== undefined) {
    var displayOrder = Number(payload.displayOrder);
    if (!Number.isInteger(displayOrder) || displayOrder < 0 || displayOrder > 10000) {
      return { errorCode: 'INVALID_GAME', message: 'The game display order is invalid.' };
    }
    updates.displayOrder = displayOrder;
  }
  if (payload.accentColor !== undefined) {
    if (!isHexColor_(payload.accentColor)) return { errorCode: 'INVALID_GAME', message: 'The game accent color is invalid.' };
    updates.accentColor = payload.accentColor;
  }
  if (!Object.keys(updates).length) {
    return { errorCode: 'INVALID_REQUEST', message: 'There are no game changes to save.' };
  }

  updateSheetRecordAtRow_('Games', stored.rowNumber, updates);
  if (updates.name !== undefined) {
    readSheetRecords_('Posters').filter(function (poster) {
      return poster.gameId === gameId;
    }).forEach(function (poster) {
      updateSheetRecordFields_('Posters', 'id', poster.id, { title: updates.name });
    });
  }
  return { entityId: gameId };
}

function deleteAdminGame_(payload) {
  var gameId = adminId_(payload.gameId);
  var stored = gameId && findSheetRecord_('Games', 'id', gameId);
  if (!stored) return { errorCode: 'GAME_NOT_FOUND', message: 'This game was not found.' };
  var hasBookings = readSheetRecords_('BookingSessions').some(function (session) {
    return session.gameId === gameId;
  });
  if (hasBookings) {
    updateSheetRecordAtRow_('Games', stored.rowNumber, {
      archived: true,
      enabled: false,
      status: 'Hidden',
    });
    readSheetRecords_('Posters').filter(function (poster) {
      return poster.gameId === gameId;
    }).forEach(function (poster) {
      updateSheetRecordFields_('Posters', 'id', poster.id, { enabled: false });
    });
  } else {
    deleteSheetRecord_('Games', 'id', gameId);
    readSheetRecords_('Posters').filter(function (poster) {
      return poster.gameId === gameId;
    }).forEach(function (poster) {
      deleteSheetRecord_('Posters', 'id', poster.id);
    });
  }
  return { entityId: gameId };
}

function toggleAdminGameEnabled_(payload) {
  var gameId = adminId_(payload.gameId);
  var stored = gameId && findSheetRecord_('Games', 'id', gameId);
  if (!stored) return { errorCode: 'GAME_NOT_FOUND', message: 'This game was not found.' };
  if (parseBooleanCell_(stored.record.archived, 'Games.archived')) {
    return { errorCode: 'GAME_ARCHIVED', message: 'Archived games cannot be enabled.' };
  }
  var enabled = !parseBooleanCell_(stored.record.enabled, 'Games.enabled');
  updateSheetRecordAtRow_('Games', stored.rowNumber, {
    enabled: enabled,
    status: enabled
      ? parseBooleanCell_(stored.record.comingSoon, 'Games.comingSoon') ? 'Coming soon' : 'Available'
      : 'Hidden',
  });
  return { entityId: gameId };
}

function addAdminPoster_(payload) {
  var gameId = adminId_(payload.gameId);
  var game = gameId && findSheetRecord_('Games', 'id', gameId);
  var imagePath = String(payload.imagePath || '').trim();
  if (!game || !isSafePosterPath_(imagePath)) {
    return { errorCode: 'INVALID_POSTER', message: 'Choose a game and a valid uploaded or built-in poster.' };
  }
  var siblings = getAdminPostersForGame_(gameId);
  var makePrimary = payload.makePrimary === true;
  var posterId = 'poster-' + Utilities.getUuid();
  var order = makePrimary
    ? 1
    : siblings.reduce(function (maximum, poster) { return Math.max(maximum, Number(poster.order) || 0); }, 0) + 1;
  appendSheetRecord_('Posters', {
    id: posterId,
    gameId: gameId,
    stationId: game.record.stationId,
    title: adminText_(payload.title, 120) || game.record.name,
    subtitle: adminText_(payload.subtitle, 160),
    imagePath: imagePath,
    focalStyle: 'full',
    order: order,
    enabled: true,
  });
  if (makePrimary) normalizeAdminPosterOrder_(gameId);
  return { data: { posterId: posterId }, entityId: posterId };
}

function replaceAdminPoster_(payload) {
  var posterId = adminId_(payload.posterId);
  var stored = posterId && findSheetRecord_('Posters', 'id', posterId);
  if (!stored) return { errorCode: 'POSTER_NOT_FOUND', message: 'This poster was not found.' };
  var updates = {};
  if (payload.title !== undefined) updates.title = adminText_(payload.title, 120);
  if (payload.subtitle !== undefined) updates.subtitle = adminText_(payload.subtitle, 160);
  if (payload.imagePath !== undefined) {
    if (!isSafePosterPath_(payload.imagePath)) {
      return { errorCode: 'INVALID_POSTER', message: 'Upload an image or choose valid built-in artwork.' };
    }
    updates.imagePath = payload.imagePath;
  }
  if (payload.enabled !== undefined) {
    if (typeof payload.enabled !== 'boolean') return { errorCode: 'INVALID_POSTER', message: 'The poster status is invalid.' };
    if (!payload.enabled && getAdminPostersForGame_(stored.record.gameId).filter(function (poster) {
      return parseBooleanCell_(poster.enabled, 'Posters.enabled');
    }).length <= 1) {
      return { errorCode: 'LAST_POSTER', message: 'Each game must keep at least one enabled poster.' };
    }
    updates.enabled = payload.enabled;
  }
  if (!Object.keys(updates).length) return { errorCode: 'INVALID_REQUEST', message: 'There are no poster changes to save.' };
  updateSheetRecordAtRow_('Posters', stored.rowNumber, updates);
  return { entityId: posterId };
}

function setAdminPrimaryPoster_(payload) {
  var posterId = adminId_(payload.posterId);
  var poster = posterId && findSheetRecord_('Posters', 'id', posterId);
  if (!poster) return { errorCode: 'POSTER_NOT_FOUND', message: 'This poster was not found.' };
  if (!parseBooleanCell_(poster.record.enabled, 'Posters.enabled')) {
    return { errorCode: 'POSTER_DISABLED', message: 'Enable this poster before making it primary.' };
  }
  var siblings = getAdminPostersForGame_(poster.record.gameId)
    .sort(function (left, right) { return Number(left.order) - Number(right.order); });
  siblings = [poster.record].concat(siblings.filter(function (record) { return record.id !== posterId; }));
  siblings.forEach(function (record, index) {
    updateSheetRecordFields_('Posters', 'id', record.id, { order: index + 1 });
  });
  return { entityId: posterId };
}

function removeAdminPoster_(payload) {
  var posterId = adminId_(payload.posterId);
  var poster = posterId && findSheetRecord_('Posters', 'id', posterId);
  if (!poster) return { errorCode: 'POSTER_NOT_FOUND', message: 'This poster was not found.' };
  var siblings = getAdminPostersForGame_(poster.record.gameId);
  if (siblings.filter(function (record) { return parseBooleanCell_(record.enabled, 'Posters.enabled'); }).length <= 1) {
    return { errorCode: 'LAST_POSTER', message: 'Each game must keep at least one enabled poster.' };
  }
  deleteSheetRecord_('Posters', 'id', posterId);
  normalizeAdminPosterOrder_(poster.record.gameId);
  return { entityId: posterId };
}

function reorderAdminPoster_(payload) {
  var posterId = adminId_(payload.posterId);
  if (payload.direction !== 'up' && payload.direction !== 'down') {
    return { errorCode: 'INVALID_REQUEST', message: 'Choose whether to move the poster up or down.' };
  }
  var poster = posterId && findSheetRecord_('Posters', 'id', posterId);
  if (!poster) return { errorCode: 'POSTER_NOT_FOUND', message: 'This poster was not found.' };
  var siblings = getAdminPostersForGame_(poster.record.gameId)
    .sort(function (left, right) { return Number(left.order) - Number(right.order); });
  var index = siblings.findIndex(function (record) { return record.id === posterId; });
  var targetIndex = index + (payload.direction === 'up' ? -1 : 1);
  if (targetIndex < 0 || targetIndex >= siblings.length) {
    return { errorCode: 'POSTER_ORDER_BOUNDARY', message: 'The poster is already at that end of the list.' };
  }
  var currentOrder = Number(siblings[index].order);
  var targetOrder = Number(siblings[targetIndex].order);
  updateSheetRecordFields_('Posters', 'id', siblings[index].id, { order: targetOrder });
  updateSheetRecordFields_('Posters', 'id', siblings[targetIndex].id, { order: currentOrder });
  return { entityId: posterId };
}

function getAdminPostersForGame_(gameId) {
  return readSheetRecords_('Posters').filter(function (poster) {
    return poster.gameId === gameId;
  });
}

function normalizeAdminPosterOrder_(gameId) {
  getAdminPostersForGame_(gameId)
    .sort(function (left, right) { return Number(left.order) - Number(right.order); })
    .forEach(function (poster, index) {
      updateSheetRecordFields_('Posters', 'id', poster.id, { order: index + 1 });
    });
}

function appendAdminMutationAudit_(actor, action, entityId, details) {
  var fieldNames = details && typeof details === 'object'
    ? Object.keys(details).filter(function (key) {
      return !/password|token|dataurl|email|recipient|code/i.test(key);
    }).slice(0, 40)
    : [];
  appendSheetRecord_('AuditLog', {
    id: Utilities.getUuid(),
    actor: actor,
    action: action,
    entityType: action,
    entityId: entityId,
    timestamp: new Date().toISOString(),
    detailsJson: JSON.stringify({ fieldNames: fieldNames }),
  });
}

function deleteSheetRecord_(sheetName, keyHeader, keyValue) {
  var stored = findSheetRecord_(sheetName, keyHeader, keyValue);
  if (!stored) return false;
  getBackendSpreadsheet_().getSheetByName(sheetName).deleteRow(stored.rowNumber);
  return true;
}

function normalizeGameStatus_(status, enabled, comingSoon) {
  if (status === 'Available' || status === 'Coming soon' || status === 'Hidden') return status;
  if (typeof enabled !== 'boolean') return '';
  return enabled ? comingSoon === true ? 'Coming soon' : 'Available' : 'Hidden';
}

function adminText_(value, maximumLength) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maximumLength);
}

function adminId_(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(value) ? value : '';
}

function adminNumber_(value, fallback, minimum, maximum) {
  var number = Number(value);
  return Number.isInteger(number) && number >= minimum && number <= maximum ? number : fallback;
}

function normalizeStringList_(value, maximumItems, maximumLength) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, maximumItems).map(function (item) {
    return adminText_(item, maximumLength);
  }).filter(function (item) { return item !== ''; });
}

function isHexColor_(value) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}

function isSafePosterPath_(value) {
  if (typeof value !== 'string' || value.length > 2000) return false;
  var path = value.trim();
  if (/^(blob:|data:|javascript:|https?:\/\/)/i.test(path)) return false;
  return /^\/src\/assets\/images\/[A-Za-z0-9._-]+$/.test(path) ||
    /^\/images\/[A-Za-z0-9._-]+$/.test(path) ||
    /^https:\/\/drive\.google\.com\/uc\?export=view&id=[A-Za-z0-9_-]+$/.test(path);
}

function bookingRangeOverlaps_(stationId, date, startTime, endTime) {
  var start = bookingTimeToMinutes_(startTime);
  var end = bookingTimeToMinutes_(endTime);
  return readPublicBookedRanges_().some(function (range) {
    var rangeStart = bookingTimeToMinutes_(range.startTime);
    var rangeEnd = bookingTimeToMinutes_(range.endTime);
    return range.stationId === stationId && range.date === date &&
      start < rangeEnd && rangeStart < end;
  });
}

function adminTimeMinutes_(value, allowTwentyFour) {
  if (allowTwentyFour && value === '24:00') return 1440;
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return -1;
  var parts = value.split(':');
  return Number(parts[0]) * 60 + Number(parts[1]);
}

function isAdminDate_(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  var date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function setAdminSlotDisabled_(payload) {
  var stationId = String(payload.stationId || '');
  var date = String(payload.date || '');
  var startTime = String(payload.startTime || '');
  var disabled = payload.disabled === true;
  var stationExists = readSheetRecords_('Stations').some(function (record) {
    return record.id === stationId;
  });
  var start = adminTimeMinutes_(startTime, false);
  if (!stationExists || !isAdminDate_(date) || start < 0 || start % 60 !== 0 ||
      typeof payload.disabled !== 'boolean') {
    return { errorCode: 'INVALID_SLOT', message: 'The station, date, time, or slot status is invalid.' };
  }
  var endTime = minutesToBookingTime_(start + 60);
  if (disabled && bookingRangeOverlaps_(stationId, date, startTime, endTime)) {
    return { errorCode: 'SLOT_OCCUPIED', message: 'A booking or active hold already uses this time.' };
  }

  readSheetRecords_('SlotOverrides').filter(function (override) {
    return override.stationId === stationId && override.date === date &&
      override.state === 'disabled' && timeRangesOverlap_(startTime, endTime, override.startTime, override.endTime);
  }).forEach(function (override) {
    deleteSheetRecord_('SlotOverrides', 'id', override.id);
  });
  if (disabled) {
    appendSheetRecord_('SlotOverrides', {
      id: 'override-' + Utilities.getUuid(),
      stationId: stationId,
      date: date,
      startTime: startTime,
      endTime: endTime,
      state: 'disabled',
      reason: adminText_(payload.reason, 160) || 'Maintenance / Staff hold',
    });
  }
  return { entityId: stationId + ':' + date + ':' + startTime };
}

function addAdminCustomSlot_(payload) {
  var stationId = String(payload.stationId || '');
  var date = String(payload.date || '');
  var start = adminTimeMinutes_(String(payload.startTime || ''), false);
  var stationExists = readSheetRecords_('Stations').some(function (record) {
    return record.id === stationId;
  });
  if (!stationExists || !isAdminDate_(date) || start < 0 || start % 60 !== 0) {
    return { errorCode: 'INVALID_SLOT', message: 'The station, date, or slot time is invalid.' };
  }
  var startTime = minutesToBookingTime_(Math.floor(start / 60) * 60);
  var endTime = minutesToBookingTime_(Math.floor(start / 60) * 60 + 60);
  if (bookingRangeOverlaps_(stationId, date, startTime, endTime)) {
    return { errorCode: 'SLOT_OCCUPIED', message: 'A booking or active hold already uses this time.' };
  }

  var extension = findScheduleExtension_(stationId, date);
  if (extension) {
    var removed = parseJsonCell_(extension.record.removedStartTimes, 'ScheduleExtensions.removedStartTimes')
      .filter(function (time) { return time !== startTime; });
    updateSheetRecordAtRow_('ScheduleExtensions', extension.rowNumber, {
      removedStartTimes: JSON.stringify(removed),
    });
  } else {
    var settings = readSettingsMap_();
    appendSheetRecord_('ScheduleExtensions', {
      stationId: stationId,
      date: date,
      openTime: settings.operatingOpenTime,
      closeTime: settings.operatingCloseTime,
      removedStartTimes: '[]',
    });
  }

  var existing = readSheetRecords_('SlotOverrides').find(function (override) {
    return override.stationId === stationId && override.date === date &&
      override.state === 'custom-added' && override.startTime === startTime;
  });
  if (!existing) {
    appendSheetRecord_('SlotOverrides', {
      id: 'slot-' + Utilities.getUuid(),
      stationId: stationId,
      date: date,
      startTime: startTime,
      endTime: endTime,
      state: 'custom-added',
      reason: '',
    });
  }
  return { entityId: stationId + ':' + date + ':' + startTime };
}

function removeAdminUnbookedSlot_(payload) {
  var stationId = String(payload.stationId || '');
  var date = String(payload.date || '');
  var start = adminTimeMinutes_(String(payload.startTime || ''), false);
  var stationExists = readSheetRecords_('Stations').some(function (record) {
    return record.id === stationId;
  });
  if (!stationExists || !isAdminDate_(date) || start < 0 || start % 60 !== 0) {
    return { errorCode: 'INVALID_SLOT', message: 'The station, date, or slot time is invalid.' };
  }
  var startTime = minutesToBookingTime_(Math.floor(start / 60) * 60);
  var endTime = minutesToBookingTime_(Math.floor(start / 60) * 60 + 60);
  if (bookingRangeOverlaps_(stationId, date, startTime, endTime)) {
    return { errorCode: 'SLOT_OCCUPIED', message: 'A booking or active hold already uses this time.' };
  }

  readSheetRecords_('SlotOverrides').filter(function (override) {
    return override.stationId === stationId && override.date === date &&
      timeRangesOverlap_(startTime, endTime, override.startTime, override.endTime);
  }).forEach(function (override) {
    deleteSheetRecord_('SlotOverrides', 'id', override.id);
  });
  var extension = findScheduleExtension_(stationId, date);
  if (extension) {
    var removed = parseJsonCell_(extension.record.removedStartTimes, 'ScheduleExtensions.removedStartTimes');
    if (removed.indexOf(startTime) === -1) removed.push(startTime);
    updateSheetRecordAtRow_('ScheduleExtensions', extension.rowNumber, {
      removedStartTimes: JSON.stringify(removed),
    });
  } else {
    var settings = readSettingsMap_();
    appendSheetRecord_('ScheduleExtensions', {
      stationId: stationId,
      date: date,
      openTime: settings.operatingOpenTime,
      closeTime: settings.operatingCloseTime,
      removedStartTimes: JSON.stringify([startTime]),
    });
  }
  return { entityId: stationId + ':' + date + ':' + startTime };
}

function extendAdminStationSchedule_(payload) {
  var stationId = String(payload.stationId || '');
  var date = String(payload.date || '');
  var openTime = String(payload.openTime || '');
  var closeTime = String(payload.closeTime || '');
  var stationExists = readSheetRecords_('Stations').some(function (record) {
    return record.id === stationId;
  });
  var opening = adminTimeMinutes_(openTime, false);
  var closing = adminTimeMinutes_(closeTime, true);
  if (!stationExists || !isAdminDate_(date) || opening < 0 || closing <= opening ||
      opening % 60 !== 0 || closing % 60 !== 0) {
    return { errorCode: 'INVALID_SCHEDULE', message: 'Enter a valid station schedule with closing after opening.' };
  }
  var extension = findScheduleExtension_(stationId, date);
  if (extension) {
    updateSheetRecordAtRow_('ScheduleExtensions', extension.rowNumber, {
      openTime: openTime,
      closeTime: closeTime,
    });
  } else {
    appendSheetRecord_('ScheduleExtensions', {
      stationId: stationId,
      date: date,
      openTime: openTime,
      closeTime: closeTime,
      removedStartTimes: '[]',
    });
  }
  return { entityId: stationId + ':' + date };
}

function findScheduleExtension_(stationId, date) {
  var sheet = getBackendSpreadsheet_().getSheetByName('ScheduleExtensions');
  var lastRow = sheet.getLastRow();
  var lastColumn = sheet.getLastColumn();
  if (lastRow < 2) return null;
  var values = sheet.getRange(1, 1, lastRow, lastColumn).getDisplayValues();
  var headers = values[0].map(function (header) { return String(header).trim(); });
  var stationIndex = headers.indexOf('stationId');
  var dateIndex = headers.indexOf('date');
  for (var index = 1; index < values.length; index += 1) {
    if (values[index][stationIndex] !== stationId || values[index][dateIndex] !== date) continue;
    var record = {};
    headers.forEach(function (header, columnIndex) {
      if (header) record[header] = values[index][columnIndex];
    });
    return { rowNumber: index + 1, record: record };
  }
  return null;
}

function updateAdminSettings_(payload) {
  var current = getSettings_();
  var updates = payload.settings && typeof payload.settings === 'object'
    ? payload.settings
    : payload;
  var allowed = [
    'businessName',
    'supportContact',
    'shopAddress',
    'currencySymbol',
    'defaultPricePer30Min',
    'defaultPricePerHour',
    'minBookingDurationMinutes',
    'operatingOpenTime',
    'operatingCloseTime',
    'open24Hours',
    'disclaimerText',
    'notificationsEnabled',
    'printerPreferences',
  ];
  var keys = Object.keys(updates);
  if (!keys.length || keys.some(function (key) { return allowed.indexOf(key) === -1; })) {
    return { errorCode: 'INVALID_SETTINGS', message: 'The settings update contains unsupported fields.' };
  }
  var next = Object.assign({}, current, updates);
  if (!adminText_(next.businessName, 100) || !adminText_(next.supportContact, 200) ||
      !adminText_(next.shopAddress, 500) || !adminText_(next.currencySymbol, 5) ||
      !adminText_(next.disclaimerText, 2000)) {
    return { errorCode: 'INVALID_SETTINGS', message: 'Business name, contact, address, currency, and disclaimer are required.' };
  }
  var halfHourPrice = Number(next.defaultPricePer30Min);
  var hourPrice = Number(next.defaultPricePerHour);
  var minimum = Number(next.minBookingDurationMinutes);
  if (!Number.isFinite(halfHourPrice) || halfHourPrice <= 0 ||
      !Number.isFinite(hourPrice) || hourPrice <= 0 ||
      !Number.isInteger(minimum) || minimum < 60 || minimum > 1440 || minimum % 60 !== 0) {
    return { errorCode: 'INVALID_SETTINGS', message: 'Prices and minimum booking duration must be valid positive values.' };
  }
  if (typeof next.open24Hours !== 'boolean' || typeof next.notificationsEnabled !== 'boolean') {
    return { errorCode: 'INVALID_SETTINGS', message: 'The operating-hours or notification setting is invalid.' };
  }
  var opening = adminTimeMinutes_(next.operatingOpenTime, false);
  var closing = adminTimeMinutes_(next.operatingCloseTime, true);
  if (opening < 0 || closing <= opening) {
    return { errorCode: 'INVALID_SCHEDULE', message: 'Closing time must be later than opening time.' };
  }
  var printer = next.printerPreferences;
  if (!printer || typeof printer !== 'object' || Array.isArray(printer) ||
      typeof printer.autoPrintPreference !== 'boolean' ||
      (printer.paperWidth !== '80mm' && printer.paperWidth !== 'A4') ||
      typeof printer.includeDisclaimerOnReceipt !== 'boolean' ||
      typeof printer.footerNote !== 'string' || printer.footerNote.length > 300) {
    return { errorCode: 'INVALID_SETTINGS', message: 'The receipt printer preferences are invalid.' };
  }

  var persisted = {
    businessName: adminText_(next.businessName, 100),
    supportContact: adminText_(next.supportContact, 200),
    shopAddress: adminText_(next.shopAddress, 500),
    currencySymbol: adminText_(next.currencySymbol, 5),
    defaultPricePer30Min: halfHourPrice,
    defaultPricePerHour: hourPrice,
    minBookingDurationMinutes: minimum,
    operatingOpenTime: next.operatingOpenTime,
    operatingCloseTime: next.operatingCloseTime,
    open24Hours: next.open24Hours,
    disclaimerText: adminText_(next.disclaimerText, 2000),
    notificationsEnabled: next.notificationsEnabled,
    printerPreferences: {
      autoPrintPreference: printer.autoPrintPreference,
      paperWidth: printer.paperWidth,
      includeDisclaimerOnReceipt: printer.includeDisclaimerOnReceipt,
      footerNote: printer.footerNote.trim(),
    },
  };
  Object.keys(persisted).forEach(function (key) {
    upsertSettingValue_(key, persisted[key]);
  });
  return { entityId: 'settings' };
}

function releaseAdminBookedSlotForNoShow_(payload, admin) {
  var bookingId = adminId_(payload.bookingId);
  var booking = bookingId && findSheetRecord_('Bookings', 'id', bookingId);
  if (!booking) return { errorCode: 'BOOKING_NOT_FOUND', message: 'This booking was not found.' };
  var sessions = readSheetRecords_('BookingSessions').filter(function (session) {
    return session.bookingId === bookingId;
  });
  if (!sessions.length) return { errorCode: 'BOOKING_SESSIONS_NOT_FOUND', message: 'This booking has no reserved sessions.' };
  var now = new Date().toISOString();
  var note = adminText_(payload.note, 200) || 'Released manually due to customer no-show';
  sessions.forEach(function (session) {
    if (parseBooleanCell_(session.released, 'BookingSessions.released')) return;
    updateSheetRecordFields_('BookingSessions', 'id', session.id, {
      released: true,
      releasedAt: now,
      releaseNote: note,
    });
  });
  var refreshed = readSheetRecords_('BookingSessions').filter(function (session) {
    return session.bookingId === bookingId;
  });
  if (refreshed.every(function (session) { return parseBooleanCell_(session.released, 'BookingSessions.released'); })) {
    updateSheetRecordAtRow_('Bookings', booking.rowNumber, { status: 'Cancelled' });
  }
  appendSheetRecord_('BookingHistory', {
    bookingId: bookingId,
    timestamp: now,
    action: 'Slot Released (No-Show)',
    note: note,
    actor: admin.username,
  });
  return { entityId: bookingId };
}

function uploadAdminPoster_(payload) {
  try {
    var uploaded = uploadPoster_(payload);
    return { data: uploaded, entityId: uploaded.fileId };
  } catch (error) {
    return {
      errorCode: 'POSTER_UPLOAD_FAILED',
      message: error instanceof Error ? error.message : 'The poster could not be uploaded.',
    };
  }
}

function timeRangesOverlap_(startA, endA, startB, endB) {
  var aStart = bookingTimeToMinutes_(startA);
  var aEnd = bookingTimeToMinutes_(endA);
  var bStart = bookingTimeToMinutes_(startB);
  var bEnd = bookingTimeToMinutes_(endB);
  return aStart >= 0 && aEnd > aStart && bStart >= 0 && bEnd > bStart &&
    aStart < bEnd && bStart < aEnd;
}

function minutesToBookingTime_(minutes) {
  var hours = Math.floor(minutes / 60);
  var remainder = minutes % 60;
  return (hours < 10 ? '0' : '') + hours + ':' + (remainder < 10 ? '0' : '') + remainder;
}
