function getSettings_() {
  var settings = readSettingsMap_();
  var publicSettings = getPublicCatalog_().settings;
  return Object.assign({}, publicSettings, {
    notificationsEnabled: settings.notificationsEnabled === true,
    printerPreferences: settings.printerPreferences,
  });
}

function updateSettings_(updates) {
  var result = updateAdminSettings_(updates || {});
  if (result.errorCode) throw new Error(result.message);
  return getSettings_();
}

function upsertSettingValue_(key, value) {
  var stored = findSheetRecord_('Settings', 'key', key);
  var serialized = JSON.stringify(value);
  if (stored) {
    updateSheetRecordAtRow_('Settings', stored.rowNumber, { value: serialized });
  } else {
    appendSheetRecord_('Settings', { key: key, value: serialized });
  }
}
