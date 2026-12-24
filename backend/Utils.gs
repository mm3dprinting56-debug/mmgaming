function safeSheetValue_(value) {
  if (value === null || value === undefined) return '';
  var normalized = typeof value === 'object' ? JSON.stringify(value) : value;
  if (typeof normalized === 'string' && /^[=+\-@]/.test(normalized)) {
    return "'" + normalized;
  }
  return normalized;
}

function withScriptLock_(callback) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    return callback();
  } finally {
    lock.releaseLock();
  }
}

function getBackendSpreadsheet_() {
  var spreadsheetId = PropertiesService.getScriptProperties().getProperty(
    SCRIPT_PROPERTY_KEYS.spreadsheetId
  );
  if (!spreadsheetId) {
    throw new Error('Backend spreadsheet is not initialized. Run setupProject() first.');
  }
  return SpreadsheetApp.openById(spreadsheetId);
}

function apiNotImplemented_(action) {
  return apiResult_(
    false,
    null,
    'Action "' + action + '" is not implemented yet.',
    'ACTION_NOT_IMPLEMENTED'
  );
}

function appendSheetRecord_(sheetName, record) {
  var sheet = getBackendSpreadsheet_().getSheetByName(sheetName);
  if (!sheet) throw new Error('Required backend sheet "' + sheetName + '" is missing.');
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  var values = headers.map(function (header) {
    return safeSheetValue_(record[header]);
  });
  var rowNumber = sheet.getLastRow() + 1;
  sheet.getRange(rowNumber, 1, 1, headers.length).setValues([values]);
  return rowNumber;
}

function findSheetRecord_(sheetName, keyHeader, keyValue) {
  var sheet = getBackendSpreadsheet_().getSheetByName(sheetName);
  if (!sheet) throw new Error('Required backend sheet "' + sheetName + '" is missing.');
  var lastRow = sheet.getLastRow();
  var lastColumn = sheet.getLastColumn();
  if (lastRow < 2 || lastColumn < 1) return null;

  var values = sheet.getRange(1, 1, lastRow, lastColumn).getDisplayValues();
  var headers = values[0].map(function (header) { return String(header).trim(); });
  var keyIndex = headers.indexOf(keyHeader);
  if (keyIndex < 0) throw new Error('Required column "' + keyHeader + '" is missing from ' + sheetName + '.');

  for (var index = 1; index < values.length; index += 1) {
    if (values[index][keyIndex] === keyValue) {
      var record = {};
      headers.forEach(function (header, columnIndex) {
        if (header) record[header] = values[index][columnIndex];
      });
      return { rowNumber: index + 1, record: record };
    }
  }
  return null;
}

function updateSheetRecordFields_(sheetName, keyHeader, keyValue, updates) {
  var stored = findSheetRecord_(sheetName, keyHeader, keyValue);
  if (!stored) return false;
  updateSheetRecordAtRow_(sheetName, stored.rowNumber, updates);
  return true;
}

function updateSheetRecordAtRow_(sheetName, rowNumber, updates) {
  var sheet = getBackendSpreadsheet_().getSheetByName(sheetName);
  if (!sheet) throw new Error('Required backend sheet "' + sheetName + '" is missing.');
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  var range = sheet.getRange(rowNumber, 1, 1, headers.length);
  var values = range.getDisplayValues()[0];
  Object.keys(updates).forEach(function (key) {
    var index = headers.indexOf(key);
    if (index < 0) throw new Error('Required column "' + key + '" is missing from ' + sheetName + '.');
    values[index] = safeSheetValue_(updates[key]);
  });
  range.setValues([values]);
}
