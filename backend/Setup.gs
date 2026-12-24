function setupProject() {
  var properties = PropertiesService.getScriptProperties();
  var spreadsheetId = properties.getProperty(SCRIPT_PROPERTY_KEYS.spreadsheetId);
  var posterFolderId = properties.getProperty(SCRIPT_PROPERTY_KEYS.posterFolderId);

  if (!spreadsheetId) {
    var spreadsheet = SpreadsheetApp.create('MM Gaming Cafe - Test Backend');
    spreadsheetId = spreadsheet.getId();
    properties.setProperty(SCRIPT_PROPERTY_KEYS.spreadsheetId, spreadsheetId);
  }
  if (!posterFolderId) {
    var folder = DriveApp.createFolder('MM Gaming Cafe Posters - Test');
    posterFolderId = folder.getId();
    properties.setProperty(SCRIPT_PROPERTY_KEYS.posterFolderId, posterFolderId);
  }

  var targetSpreadsheet = SpreadsheetApp.openById(spreadsheetId);
  targetSpreadsheet.setSpreadsheetTimeZone(APP_TIME_ZONE);
  var addedHeaders = [];
  Object.keys(SHEET_HEADERS).forEach(function (sheetName) {
    var sheet = ensureSheetSchema_(targetSpreadsheet, sheetName, SHEET_HEADERS[sheetName]);
    addedHeaders.push(sheetName);
  });

  var seedCounts = seedMissingRows_(targetSpreadsheet);
  var adminCreated = initializeAdminCredentials_();

  var result = {
    spreadsheetId: spreadsheetId,
    spreadsheetUrl: targetSpreadsheet.getUrl(),
    posterFolderId: posterFolderId,
    createdOrVerifiedSheets: addedHeaders,
    seededRows: seedCounts,
    adminCredentialsInitialized: adminCreated,
    seededBookings: 0,
  };
  console.log(JSON.stringify(result));
  return result;
}

function ensureSheetSchema_(spreadsheet, sheetName, requiredHeaders) {
  var sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(sheetName);
  }

  var lastColumn = sheet.getLastColumn();
  var lastRow = sheet.getLastRow();
  if (lastRow === 0 || lastColumn === 0) {
    sheet.getRange(1, 1, 1, requiredHeaders.length).setValues([requiredHeaders]);
    sheet.setFrozenRows(1);
    styleHeaderRow_(sheet, requiredHeaders.length);
    formatTextColumns_(sheet, requiredHeaders);
    return sheet;
  }

  var existingHeaders = sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0];
  if (!existingHeaders.some(function (header) { return String(header).trim() !== ''; })) {
    throw new Error(
      'Sheet "' + sheetName + '" has data but no recognizable header. It was not modified.'
    );
  }

  var missingHeaders = requiredHeaders.filter(function (header) {
    return existingHeaders.indexOf(header) === -1;
  });
  if (missingHeaders.length) {
    var startColumn = lastColumn + 1;
    sheet.getRange(1, startColumn, 1, missingHeaders.length).setValues([missingHeaders]);
    existingHeaders = existingHeaders.concat(missingHeaders);
  }

  sheet.setFrozenRows(1);
  styleHeaderRow_(sheet, existingHeaders.length);
  formatTextColumns_(sheet, existingHeaders);
  return sheet;
}

function styleHeaderRow_(sheet, width) {
  sheet.getRange(1, 1, 1, width).setFontWeight('bold');
}

function formatTextColumns_(sheet, headers) {
  var textHeaderPattern = /(^id$|id$|^value$|date|time|mobile|phone|email|token|request|salt|hash)/i;
  headers.forEach(function (header, index) {
    if (textHeaderPattern.test(String(header))) {
      sheet.getRange(1, index + 1, sheet.getMaxRows(), 1).setNumberFormat('@');
    }
  });
}

function seedMissingRows_(spreadsheet) {
  var counts = {};
  var seeds = seedRecords_();
  Object.keys(seeds).forEach(function (sheetName) {
    counts[sheetName] = appendMissingRecords_(spreadsheet.getSheetByName(sheetName), seeds[sheetName]);
  });
  return counts;
}

function appendMissingRecords_(sheet, records) {
  if (!records.length) return 0;
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  var keyColumn = headers.indexOf('id');
  if (keyColumn < 0) keyColumn = headers.indexOf('key');
  if (keyColumn < 0) {
    throw new Error('Seeded sheet "' + sheet.getName() + '" has no id/key column.');
  }

  var lastRow = sheet.getLastRow();
  var existingKeys = lastRow > 1
    ? sheet.getRange(2, keyColumn + 1, lastRow - 1, 1).getDisplayValues()
      .map(function (row) { return row[0]; })
    : [];
  var existingSet = {};
  existingKeys.forEach(function (key) { existingSet[String(key)] = true; });

  var rows = records.filter(function (record) {
    var key = String(record.id !== undefined ? record.id : record.key);
    if (existingSet[key]) return false;
    existingSet[key] = true;
    return true;
  }).map(function (record) {
    return headers.map(function (header) {
      return safeSheetValue_(record[header]);
    });
  });

  if (rows.length) {
    sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, headers.length).setValues(rows);
  }
  return rows.length;
}

function seedRecords_() {
  var stations = [
    {
      id: 'ps5',
      name: 'Screen 1 – PS5',
      shortName: 'PS5',
      screenLabel: 'Screen 1',
      badge: '4K',
      posterRule: 'carousel-3',
      enabled: true,
      description: 'Flagship PlayStation 5 4K lounge station dedicated to GTA 6.',
    },
    {
      id: 'ps4',
      name: 'Screen 2 – PS4',
      shortName: 'PS4',
      screenLabel: 'Screen 2',
      badge: '',
      posterRule: 'per-game-carousel',
      enabled: true,
      description: 'PlayStation 4 Pro shared station with four blockbuster titles.',
    },
    {
      id: 'system',
      name: 'Screen 3 – System',
      shortName: 'System',
      screenLabel: 'Screen 3',
      badge: '',
      posterRule: 'per-game-carousel',
      enabled: true,
      description: 'High-refresh PC racing & simulation rig with wheel & pedal setup.',
    },
    {
      id: 'jcb-sand',
      name: 'Screen 4 – JCB Sand',
      shortName: 'JCB Sand',
      screenLabel: 'Screen 4',
      badge: '',
      posterRule: 'carousel-3',
      enabled: true,
      description: 'Dedicated heavy-equipment JCB Sand simulator station.',
    },
  ];

  var games = [
    {
      id: 'gta-6', stationId: 'ps5', name: 'GTA 6',
      description: 'Explore Vice City in 4K HDR on Screen 1 PlayStation 5.',
      enabled: true, status: 'Available', comingSoon: false, archived: false,
      highlights: [], videoPath: '', displayOrder: 1, pricePer30Min: 150,
      pricePerHour: 300, accentColor: '#ec248f',
    },
    {
      id: 'gta-5', stationId: 'ps4', name: 'GTA 5',
      description: 'Open-world Los Santos story and freeroam action on PS4.',
      enabled: true, status: 'Available', comingSoon: false, archived: false,
      highlights: [], videoPath: '', displayOrder: 2, pricePer30Min: 100,
      pricePerHour: 200, accentColor: '#22c55e',
    },
    {
      id: 'god-of-war-3', stationId: 'ps4', name: 'God of War 3',
      description: 'Mythic hack-and-slash combat remastered on PlayStation 4.',
      enabled: true, status: 'Available', comingSoon: false, archived: false,
      highlights: [], videoPath: '', displayOrder: 3, pricePer30Min: 100,
      pricePerHour: 200, accentColor: '#ef4444',
    },
    {
      id: 'spider-man-3', stationId: 'ps4', name: 'Spider-Man 3',
      description: 'High-flying urban web-swinging action adventure on PS4.',
      enabled: true, status: 'Available', comingSoon: false, archived: false,
      highlights: [], videoPath: '', displayOrder: 4, pricePer30Min: 100,
      pricePerHour: 200, accentColor: '#3b82f6',
    },
    {
      id: 'wwe-2025', stationId: 'ps4', name: 'WWE 2025',
      description: 'Ringside multiplayer wrestling championship on PS4.',
      enabled: true, status: 'Available', comingSoon: false, archived: false,
      highlights: [], videoPath: '', displayOrder: 5, pricePer30Min: 100,
      pricePerHour: 200, accentColor: '#f59e0b',
    },
    {
      id: 'forza-horizon', stationId: 'system', name: 'Forza Horizon',
      description: 'Open-world festival racing with steering-wheel feedback.',
      enabled: true, status: 'Available', comingSoon: false, archived: false,
      highlights: [], videoPath: '', displayOrder: 6, pricePer30Min: 120,
      pricePerHour: 240, accentColor: '#f43f5e',
    },
    {
      id: 'euro-truck-simulator-2', stationId: 'system', name: 'Euro Truck Simulator 2',
      description: 'Long-haul European highway freight simulator on PC rig.',
      enabled: true, status: 'Available', comingSoon: false, archived: false,
      highlights: [], videoPath: '', displayOrder: 7, pricePer30Min: 100,
      pricePerHour: 200, accentColor: '#0ea5e9',
    },
    {
      id: 'assetto-corsa', stationId: 'system', name: 'Assetto Corsa',
      description: 'Precision motorsport track simulation with force feedback.',
      enabled: true, status: 'Available', comingSoon: false, archived: false,
      highlights: [], videoPath: '', displayOrder: 8, pricePer30Min: 120,
      pricePerHour: 240, accentColor: '#e11d48',
    },
    {
      id: 'jcb-sand-game', stationId: 'jcb-sand', name: 'JCB Sand Game',
      description: 'Realistic sand quarry excavation & wheel-loader controls.',
      enabled: true, status: 'Coming soon', comingSoon: true, archived: false,
      highlights: [], videoPath: '', displayOrder: 9, pricePer30Min: 100,
      pricePerHour: 200, accentColor: '#f59e0b',
    },
  ];

  var posterPath = '/src/assets/images/';
  var posters = [
    ['poster-gta6-1', 'gta-6', 'ps5', 'GTA 6', 'Vice Sunset Duo · 4K HDR', 'poster_gta6_sunset_1796791163659.jpg', 'full', 1],
    ['poster-gta6-2', 'gta-6', 'ps5', 'GTA 6', 'Ocean Drive Twilight Skyline', 'hero_vice_backdrop_1796791162306.jpg', 'full', 2],
    ['poster-gta6-3', 'gta-6', 'ps5', 'GTA 6', 'Vice Neon Boulevard Edition', 'poster_gta6_sunset_1796791163659.jpg', 'warm-dusk', 3],
    ['poster-jcb-1', 'jcb-sand-game', 'jcb-sand', 'JCB Sand Game', 'Heavy Wheel Loader Quarry', 'poster_jcb_sand_1796791163402.jpg', 'full', 1],
    ['poster-jcb-2', 'jcb-sand-game', 'jcb-sand', 'JCB Sand Game', 'Sunset Hydraulic Excavator', 'poster_jcb_quarry_sunset_1796791163876.jpg', 'full', 2],
    ['poster-jcb-3', 'jcb-sand-game', 'jcb-sand', 'JCB Sand Game', 'Floodlight Excavation Shift', 'poster_jcb_quarry_sunset_1796791163876.jpg', 'warm-dusk', 3],
    ['poster-gta5-1', 'gta-5', 'ps4', 'GTA 5', 'Los Santos Coastal Strip · Open World', 'poster_gta5_wide_1796792482133.jpg', 'full', 1],
    ['poster-gow3-1', 'god-of-war-3', 'ps4', 'God of War 3', 'Remastered Edition · Olympus Action', 'poster_gow3_wide_1796792479707.jpg', 'full', 1],
    ['poster-spiderman3-1', 'spider-man-3', 'ps4', 'Spider-Man 3', 'Twilight Skyline Web-Swinging', 'poster_spiderman3_wide_1796792480411.jpg', 'full', 1],
    ['poster-wwe2025-1', 'wwe-2025', 'ps4', 'WWE 2025', 'Main Event Championship Arena', 'poster_wwe2025_wide_1796792481671.jpg', 'full', 1],
    ['poster-forza-1', 'forza-horizon', 'system', 'Forza Horizon', 'Coastal Drift Festival · Wheel & Pedal Rig', 'poster_forza_wide_1796792482051.jpg', 'full', 1],
    ['poster-ets2-1', 'euro-truck-simulator-2', 'system', 'Euro Truck Simulator 2', 'Alpine Viaduct Long-Haul Freight Sim', 'poster_ets2_wide_1796792483191.jpg', 'full', 1],
    ['poster-assetto-1', 'assetto-corsa', 'system', 'Assetto Corsa', 'Wet Chicane GT3 · Force Feedback Track Sim', 'poster_assetto_wide_1796792482958.jpg', 'full', 1],
  ].map(function (row) {
    return {
      id: row[0],
      gameId: row[1],
      stationId: row[2],
      title: row[3],
      subtitle: row[4],
      imagePath: posterPath + row[5],
      focalStyle: row[6],
      order: row[7],
      enabled: true,
    };
  });

  var settings = [
    { key: 'businessName', value: 'MM Gaming Cafe' },
    { key: 'supportContact', value: '[Add Support Phone / Email in Settings]' },
    { key: 'shopAddress', value: '[Add Gaming Cafe Address in Settings]' },
    { key: 'currencySymbol', value: '₹' },
    { key: 'defaultPricePer30Min', value: 150 },
    { key: 'defaultPricePerHour', value: 300 },
    { key: 'minBookingDurationMinutes', value: 60 },
    { key: 'operatingOpenTime', value: '09:00' },
    { key: 'operatingCloseTime', value: '22:00' },
    { key: 'open24Hours', value: true },
    { key: 'disclaimerText', value: 'I agree to play only the game(s) I have booked on the assigned station and follow all gaming cafe rules.' },
    { key: 'notificationsEnabled', value: true },
    { key: 'otpExpiryMinutes', value: OTP_EXPIRY_MINUTES },
    { key: 'otpMaxAttempts', value: OTP_MAX_ATTEMPTS },
    { key: 'printerPreferences', value: { autoPrintPreference: false, paperWidth: '80mm', includeDisclaimerOnReceipt: true, footerNote: 'Arrive 5 minutes before your booked time.' } },
  ];

  return {
    Stations: stations,
    Games: games.map(function (game) {
      var copy = Object.assign({}, game);
      copy.highlights = JSON.stringify(copy.highlights);
      return copy;
    }),
    Posters: posters,
    Settings: settings.map(function (setting) {
      return { key: setting.key, value: JSON.stringify(setting.value) };
    }),
  };
}
