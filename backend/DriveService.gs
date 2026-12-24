function validatePosterUpload_(mimeType, byteLength) {
  if (ALLOWED_POSTER_MIME_TYPES.indexOf(String(mimeType || '').toLowerCase()) === -1) {
    throw new Error('Unsupported poster image type.');
  }
  var size = Number(byteLength);
  if (!Number.isFinite(size) || size <= 0 || size > MAX_POSTER_BYTES) {
    throw new Error('Poster image must be between 1 byte and 10 MB.');
  }
  return true;
}

function getPosterFolder_() {
  var folderId = PropertiesService.getScriptProperties().getProperty(
    SCRIPT_PROPERTY_KEYS.posterFolderId
  );
  if (!folderId) {
    throw new Error('Poster folder is not initialized. Run setupProject() first.');
  }
  return DriveApp.getFolderById(folderId);
}

function uploadPoster_(payload) {
  if (!payload || typeof payload !== 'object' || typeof payload.dataUrl !== 'string') {
    throw new Error('A processed poster image is required.');
  }
  var match = payload.dataUrl.match(/^data:(image\/(?:jpeg|png|webp|avif));base64,([A-Za-z0-9+/=_-]+)$/);
  if (!match) throw new Error('Poster image must be a supported base64-encoded image.');
  if (payload.dataUrl.length > Math.ceil((MAX_POSTER_BYTES * 4) / 3) + 128) {
    throw new Error('Poster image must be smaller than 10 MB.');
  }

  var mimeType = match[1].toLowerCase();
  var bytes;
  try {
    bytes = Utilities.base64Decode(match[2]);
  } catch (error) {
    throw new Error('Poster image data could not be decoded.');
  }
  validatePosterUpload_(mimeType, bytes.length);

  var safeName = typeof payload.fileName === 'string'
    ? payload.fileName.replace(/[^\w.-]+/g, '_').slice(0, 100)
    : '';
  var extension = mimeType === 'image/jpeg' ? '.jpg' : '.' + mimeType.split('/')[1];
  if (!safeName || safeName.indexOf('.') === -1) safeName = 'poster' + extension;
  var blob = Utilities.newBlob(bytes, mimeType, safeName);
  var file = getPosterFolder_().createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (error) {
    file.setTrashed(true);
    throw new Error('The poster file was uploaded but could not be shared for public viewing.');
  }
  return {
    imagePath: 'https://drive.google.com/uc?export=view&id=' + file.getId(),
    fileId: file.getId(),
  };
}
