# Guest media upload integration test

Runs the Upload Memories screen on an iOS simulator or device against a real
API. Only the system photo picker is replaced; file uploads and database writes
use the real backend. Use a local/test wedding, because this creates real uploads.

```sh
flutter test integration_test/upload_test.dart -d <device-id> \
  --dart-define=API_BASE_URL=http://localhost:4000/api \
  --dart-define=TENANT=aija-abhi \
  --dart-define=PHOTO_PATH=/absolute/path/to/photo.jpg \
  --dart-define=VIDEO_PATH=/absolute/path/to/video.mp4
```

The files must be readable from the simulator. Physical devices need files
available inside the device's filesystem; host Mac paths do not work there.

Verified on 4 November 2026 with the iPhone 17 Pro simulator (iOS 26.5):

- Photo upload: passed.
- Video upload (16,579,558 bytes): passed.
- Success message colour: green for both uploads.
- Database: both records belong to `aija-abhi`; uploaded files exist.
- Wall refresh regression: `flutter test test/guest_memories_wall_test.dart` passed.
- Static analysis of the test and upload files: clean.

The API automatically approves these records. The screen uses ‘Upload memory’
and confirms that the memory is visible after uploading. Native photo-picker
interaction is outside this test's scope.
