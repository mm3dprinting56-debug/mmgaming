function getPublicCatalog_(context) {
  var settings = context ? context.settings : readSettingsMap_();
  var publicSettings = {
    businessName: requireSetting_(settings, 'businessName'),
    supportContact: requireSetting_(settings, 'supportContact'),
    shopAddress: requireSetting_(settings, 'shopAddress'),
    currencySymbol: requireSetting_(settings, 'currencySymbol'),
    defaultPricePer30Min: Number(requireSetting_(settings, 'defaultPricePer30Min')),
    defaultPricePerHour: Number(requireSetting_(settings, 'defaultPricePerHour')),
    minBookingDurationMinutes: Number(requireSetting_(settings, 'minBookingDurationMinutes')),
    operatingOpenTime: requireSetting_(settings, 'operatingOpenTime'),
    operatingCloseTime: requireSetting_(settings, 'operatingCloseTime'),
    open24Hours: requireSetting_(settings, 'open24Hours') === true,
    disclaimerText: requireSetting_(settings, 'disclaimerText'),
  };

  if (
    !Number.isFinite(publicSettings.defaultPricePer30Min) ||
    !Number.isFinite(publicSettings.defaultPricePerHour) ||
    !Number.isFinite(publicSettings.minBookingDurationMinutes)
  ) {
    throw new Error('Public pricing or booking settings are invalid.');
  }

  var stations = (context ? context.stations : readSheetRecords_('Stations')).map(function (row) {
    return {
      id: row.id,
      name: row.name,
      shortName: row.shortName,
      screenLabel: row.screenLabel,
      badge: row.badge || undefined,
      posterRule: row.posterRule,
      enabled: parseBooleanCell_(row.enabled, 'Stations.enabled'),
      description: row.description,
    };
  });

  var games = (context ? context.games : readSheetRecords_('Games')).map(function (row) {
    return {
      id: row.id,
      stationId: row.stationId,
      name: row.name,
      description: row.description,
      enabled: parseBooleanCell_(row.enabled, 'Games.enabled'),
      status: row.status,
      comingSoon: parseBooleanCell_(row.comingSoon, 'Games.comingSoon'),
      archived: parseBooleanCell_(row.archived, 'Games.archived'),
      highlights: parseJsonCell_(row.highlights, 'Games.highlights'),
      videoPath: row.videoPath || '',
      displayOrder: Number(row.displayOrder),
      pricePer30Min: Number(row.pricePer30Min),
      pricePerHour: Number(row.pricePerHour),
      accentColor: row.accentColor,
    };
  });

  var posters = (context ? context.posters : readSheetRecords_('Posters'))
    .filter(function (row) {
      return parseBooleanCell_(row.enabled, 'Posters.enabled');
    })
    .map(function (row) {
      return {
        id: row.id,
        gameId: row.gameId,
        stationId: row.stationId,
        title: row.title,
        subtitle: row.subtitle || '',
        imagePath: row.imagePath,
        focalStyle: row.focalStyle || 'full',
        order: Number(row.order),
        enabled: true,
      };
    });

  var slotOverrides = (context ? context.slotOverrides : readSheetRecords_('SlotOverrides')).map(function (row) {
    return {
      id: row.id,
      stationId: row.stationId,
      date: row.date,
      startTime: row.startTime,
      endTime: row.endTime,
      state: row.state,
      reason: row.reason || '',
    };
  });

  var scheduleExtensions = (context ? context.scheduleExtensions : readSheetRecords_('ScheduleExtensions')).map(function (row) {
    return {
      stationId: row.stationId,
      date: row.date,
      openTime: row.openTime,
      closeTime: row.closeTime,
      removedStartTimes: Array.isArray(row.removedStartTimes)
        ? row.removedStartTimes
        : parseJsonCell_(row.removedStartTimes, 'ScheduleExtensions.removedStartTimes'),
    };
  });

  return {
    stations: stations,
    games: games,
    posters: posters,
    settings: publicSettings,
    slotOverrides: slotOverrides,
    scheduleExtensions: scheduleExtensions,
    bookedRanges: readPublicBookedRanges_(context),
    serverTime: new Date().toISOString(),
  };
}

function readPublicBookedRanges_(context) {
  var activeBookingIds = {};
  var ranges = [];
  (context ? context.bookings : readSheetRecords_('Bookings')).forEach(function (booking) {
    if (booking.status === 'Confirmed' || booking.status === 'Completed') {
      activeBookingIds[booking.id] = true;
    }
  });

  (context ? context.bookingSessions : readSheetRecords_('BookingSessions'))
    .filter(function (session) {
      return (
        activeBookingIds[session.bookingId] === true &&
        !parseBooleanCell_(session.released, 'BookingSessions.released')
      );
    })
    .forEach(function (session) {
      ranges.push({
        stationId: session.stationId,
        date: session.date,
        startTime: session.startTime,
        endTime: session.endTime,
      });
    });

  var now = new Date();
  (context ? context.bookingHolds : readSheetRecords_('BookingHolds')).forEach(function (hold) {
    if (!isBookingHoldActive_(hold, now)) return;
    parseHoldSessions_(hold.sessionsJson).forEach(function (session) {
      ranges.push({
        stationId: session.stationId,
        date: session.date,
        startTime: session.startTime,
        endTime: session.endTime,
      });
    });
  });
  return ranges;
}

function readSettingsMap_() {
  var settings = {};
  readSheetRecords_('Settings').forEach(function (row) {
    settings[row.key] = parseJsonCell_(row.value, 'Settings.' + row.key);
  });
  return settings;
}

function requireSetting_(settings, key) {
  if (!Object.prototype.hasOwnProperty.call(settings, key)) {
    throw new Error('Required public setting "' + key + '" is missing.');
  }
  return settings[key];
}

function readSheetRecords_(sheetName) {
  var sheet = getBackendSpreadsheet_().getSheetByName(sheetName);
  if (!sheet) {
    throw new Error('Required backend sheet "' + sheetName + '" is missing.');
  }

  var lastRow = sheet.getLastRow();
  var lastColumn = sheet.getLastColumn();
  if (lastRow < 1 || lastColumn < 1) {
    throw new Error('Backend sheet "' + sheetName + '" has no header row.');
  }

  var values = sheet.getRange(1, 1, lastRow, lastColumn).getDisplayValues();
  var headers = values[0].map(function (header) { return String(header).trim(); });
  return values.slice(1).filter(function (row) {
    return row.some(function (cell) { return String(cell).trim() !== ''; });
  }).map(function (row) {
    var record = {};
    headers.forEach(function (header, index) {
      if (header) record[header] = row[index];
    });
    return record;
  });
}

function parseBooleanCell_(value, fieldName) {
  if (value === true || String(value).toUpperCase() === 'TRUE') return true;
  if (value === false || String(value).toUpperCase() === 'FALSE' || value === '') return false;
  throw new Error('Invalid boolean value in ' + fieldName + '.');
}

function parseJsonCell_(value, fieldName) {
  if (value === null || value === undefined || value === '') {
    throw new Error('Missing JSON value in ' + fieldName + '.');
  }
  if (value === true || String(value).toUpperCase() === 'TRUE') return true;
  if (value === false || String(value).toUpperCase() === 'FALSE') return false;
  try {
    return JSON.parse(value);
  } catch (error) {
    throw new Error('Invalid JSON value in ' + fieldName + '.');
  }
}
