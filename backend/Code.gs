function doPost(event) {
  try {
    var rawBody = event && event.postData && event.postData.contents;
    if (!rawBody) {
      return apiOutput_(apiResult_(false, null, 'A JSON request body is required.', 'INVALID_REQUEST'));
    }

    var request;
    try {
      request = JSON.parse(rawBody);
    } catch (parseError) {
      return apiOutput_(apiResult_(false, null, 'Request body must be valid JSON.', 'INVALID_JSON'));
    }

    if (!request || typeof request !== 'object' || Array.isArray(request)) {
      return apiOutput_(apiResult_(false, null, 'Request body must be a JSON object.', 'INVALID_REQUEST'));
    }

    var result = dispatchApiAction_(request);
    return apiOutput_(result);
  } catch (error) {
    console.error('Unhandled API error: ' + (error && error.stack ? error.stack : error));
    return apiOutput_(
      apiResult_(false, null, 'The request could not be completed.', 'INTERNAL_ERROR')
    );
  }
}

function doGet() {
  return apiOutput_(apiResult_(false, null, 'Use POST for API requests.', 'METHOD_NOT_ALLOWED'));
}

function dispatchApiAction_(request) {
  if (typeof request.action !== 'string' || !request.action.trim()) {
    return apiResult_(false, null, 'An action is required.', 'INVALID_REQUEST');
  }

  if (request.action === 'getPublicData') {
    return apiResult_(true, getPublicCatalog_(), 'Public data loaded.', '');
  }

  if (request.action === 'createBookingHold') {
    return createBookingHold_(request.payload);
  }

  if (request.action === 'requestBookingOtp') {
    return requestBookingOtp_(request.payload);
  }

  if (request.action === 'verifyBookingOtpAndCreateBooking') {
    return verifyOtpAndCreateBooking_(request.payload);
  }

  if (request.action === 'releaseBookingHold') {
    return releaseBookingHold_(request.payload);
  }

  if (request.action === 'getAdminBookings') {
    return getAdminBookings_(request.token);
  }

  if (request.action === 'createAdminBooking') {
    return createAdminBooking_(request.payload, request.token);
  }

  if (request.action === 'updateAdminBookingStatus') {
    return updateAdminBookingStatus_(request.payload, request.token);
  }

  if (request.action === 'login') {
    return loginAdmin_(request.payload);
  }

  if (request.action === 'logout') {
    return logoutAdmin_(request.token);
  }

  if (request.action === 'changePassword') {
    return changeAdminPassword_(request.payload, request.token);
  }

  if (request.action === 'getAdminData') {
    return getAdminData_(request.token);
  }

  if (
    [
      'addGame',
      'updateGame',
      'deleteGame',
      'toggleGameEnabled',
      'addPoster',
      'replacePoster',
      'setPrimaryPoster',
      'removePoster',
      'reorderPoster',
      'setSlotDisabled',
      'addCustomSlot',
      'removeUnbookedSlot',
      'extendStationSchedule',
      'updateSettings',
      'releaseBookedSlotForNoShow',
      'uploadPoster',
    ].indexOf(request.action) !== -1
  ) {
    return runAdminCatalogMutation_(request.action, request.payload, request.token);
  }

  return apiResult_(
    false,
    null,
    'This action is not available in the current backend phase.',
    'ACTION_NOT_IMPLEMENTED'
  );
}

function apiResult_(success, data, message, errorCode) {
  return {
    success: Boolean(success),
    data: data === undefined ? null : data,
    message: message || '',
    errorCode: errorCode || '',
  };
}

function apiOutput_(result) {
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(
    ContentService.MimeType.JSON
  );
}
