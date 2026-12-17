// Shared by the operator review queue and the verified representative portal.
window.locationApi = async function (action, fields = {}) {
  const user = firebase.auth().currentUser;
  if (!user) throw Error('Sign in again.');
  const token = await user.getIdToken();
  const endpoint = action === 'billing' ? 'location_billing' : 'location_service';
  const response = await fetch('https://us-central1-iperspective-app.cloudfunctions.net/' + endpoint, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + token},
    body: JSON.stringify({data: {...fields, action}})
  });
  const json = await response.json();
  if (firebase.auth().currentUser?.uid !== user.uid) throw Error('Account changed. Refresh this page.');
  if (!response.ok || json.error) throw Error(json.error?.message || 'Request failed. Try again.');
  return json.result;
};

// Resize locally before upload. The service decodes and re-encodes the JPEG.
window.coverData = async file => {
  if (!file || !file.type.startsWith('image/') || file.size > 12 * 1024 * 1024)
    throw Error('Select an image up to 12 MB.');
  const source = await createImageBitmap(file);
  const factor = Math.min(1, 960 / source.width, 640 / source.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.width * factor));
  canvas.height = Math.max(1, Math.round(source.height * factor));
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  source.close();
  return canvas.toDataURL('image/jpeg', .8).split(',')[1];
};
